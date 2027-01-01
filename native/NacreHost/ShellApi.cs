using System;
using System.Collections.Generic;
using System.Data.OleDb;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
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

    /// Image d'une application. Pour celles du Microsoft Store, on lit le dessin d'origine dans le paquet :
    /// l'image fournie par le shell n'est qu'un petit logo perdu au milieu d'un carré de couleur.
    public static object Icon(string path, int size)
    {
        const string AF = "shell:AppsFolder\\";
        if (path != null && path.StartsWith(AF) && path.IndexOf('!') > 0)
        {
            try { var s = Store(path.Substring(AF.Length)); if (s != null) return s; }
            catch (Exception e) { Program.Emit("log", "icône " + path + " : " + e.Message); }
        }
        var img = ShellIcon(path, size);
        return img == null ? null : new D { ["img"] = img };
    }

    static string PackageDir(string family)
    {
        foreach (var p in new Windows.Management.Deployment.PackageManager().FindPackagesForUser("", family))
            if (!p.IsFramework && !p.IsResourcePackage) return p.InstalledLocation.Path;
        return null;
    }
    static D Store(string aumid)
    {
        int cut = aumid.IndexOf('!'); string family = aumid.Substring(0, cut), app = aumid.Substring(cut + 1);
        var dir = PackageDir(family); if (dir == null) return null;
        var x = new System.Xml.XmlDocument(); x.Load(Path.Combine(dir, "AppxManifest.xml"));
        System.Xml.XmlElement ve = null;
        foreach (System.Xml.XmlElement a in x.SelectNodes("//*[local-name()='Application']"))
            if (string.Equals(a.GetAttribute("Id"), app, StringComparison.OrdinalIgnoreCase)) ve = a.SelectSingleNode("*[local-name()='VisualElements']") as System.Xml.XmlElement;
        if (ve == null) return null;
        string best = null; int score = -1;
        foreach (var attr in new[] { "Square44x44Logo", "Square30x30Logo", "Square150x150Logo" })
        {
            var rel = ve.GetAttribute(attr); if (string.IsNullOrEmpty(rel)) continue;
            string full = Path.Combine(dir, rel), folder = Path.GetDirectoryName(full), stem = Path.GetFileNameWithoutExtension(full);
            if (!Directory.Exists(folder)) continue;
            foreach (var f in Directory.GetFiles(folder, stem + "*.png", SearchOption.AllDirectories))
            {
                var n = Path.GetFileName(f).ToLowerInvariant(); var rest = n.Substring(stem.Length);
                if (rest.Length == 0 || (rest[0] != '.' && rest[0] != '_') || f.ToLowerInvariant().Contains("contrast-")) continue;
                var m = System.Text.RegularExpressions.Regex.Match(rest, @"targetsize-(\d+)"); int px;
                if (m.Success) px = int.Parse(m.Groups[1].Value);
                else { var sc = System.Text.RegularExpressions.Regex.Match(rest, @"scale-(\d+)"); px = 44 * (sc.Success ? int.Parse(sc.Groups[1].Value) : 100) / 100; }
                // Sans plaque d'abord, puis la plus grande image ; au-delà de 256 px le gain est nul
                int s = Math.Min(px, 256) + (rest.Contains("altform-unplated") ? 400 : rest.Contains("lightunplated") ? 300 : m.Success ? 100 : 0) - (px < 40 ? 350 : 0);
                if (s > score) { score = s; best = f; }
            }
            if (score > 0) break;
        }
        if (best == null) return null;
        return new D { ["img"] = Convert.ToBase64String(File.ReadAllBytes(best)), ["plate"] = ve.GetAttribute("BackgroundColor"), ["store"] = true };
    }

    static string ShellIcon(string path, int size)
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

    /// Fichiers des icônes choisies sur le bureau (le sien et celui commun à tous). Lecture seule.
    public static object DeskSelection()
    {
        var o = new List<string>(); object loc = 0, root = Type.Missing; int h = 0;
        dynamic w = Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("9BA05972-F6A8-11CF-A442-00A0C90A8F39")));
        dynamic b = w.FindWindowSW(ref loc, ref root, 8, ref h, 1); if (b == null) return o;
        foreach (dynamic i in b.Document.SelectedItems()) { string p = i.Path; if (!string.IsNullOrEmpty(p) && (System.IO.File.Exists(p) || System.IO.Directory.Exists(p))) o.Add(p); if (o.Count >= 200) break; }
        return o;
    }
    public static object Trash()
    {
        var i = new N.SHQUERYRBINFO { cbSize = Marshal.SizeOf(typeof(N.SHQUERYRBINFO)) };
        N.SHQueryRecycleBin(null, ref i);
        return new D { ["count"] = i.i64NumItems, ["size"] = i.i64Size };
    }
}
