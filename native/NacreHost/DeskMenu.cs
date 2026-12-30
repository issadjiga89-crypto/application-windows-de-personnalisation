using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using D = System.Collections.Generic.Dictionary<string, object>;

/// Clic droit sur une zone vide du bureau : Nacre ouvre son propre menu. Sur une icône, avec Maj, ou au moindre doute,
/// rien n'est retenu et le menu de Windows s'ouvre comme d'habitude.
static class DeskMenu
{
    [StructLayout(LayoutKind.Sequential)] struct MOUSE { public N.POINT pt; public uint data, flags, time; public IntPtr extra; }
    [DllImport("user32")] static extern IntPtr WindowFromPoint(N.POINT p);
    [DllImport("user32")] static extern IntPtr GetAncestor(IntPtr h, uint f);
    static volatile bool on, set; static bool ate; static Thread loop; static IntPtr hook; static N.HookProc proc; static volatile N.RECT[] icons; static readonly AutoResetEvent wake = new AutoResetEvent(false);

    public static bool Set(bool v)
    {
        on = v; if (!v || loop != null) return true;
        // Fil à part : la souris ne doit jamais attendre le reste du moteur. Le crochet n'est posé que lorsque le curseur
        // est sur le bureau nu : dans les applications et les jeux, Nacre ne touche pas à la souris.
        loop = new Thread(() =>
        {
            proc = Proc; var t = new System.Windows.Forms.Timer { Interval = 50 };
            t.Tick += (s, e) =>
            {
                bool want; try { want = ate || (on && Bare(Cursor.Position)); } catch { want = false; } if (want == (hook != IntPtr.Zero)) return;
                if (want) { icons = null; hook = N.SetWindowsHookEx(14, proc, N.GetModuleHandle(null), 0); set = hook != IntPtr.Zero; wake.Set(); } else { N.UnhookWindowsHookEx(hook); hook = IntPtr.Zero; set = false; }
            };
            t.Start(); Application.Run();
        }) { IsBackground = true, Priority = ThreadPriority.Highest }; loop.Start();
        new Thread(() => { for (; ; ) { if (set) Read(); wake.WaitOne(set ? 2200 : 60000); } }) { IsBackground = true }.Start();
        return true;
    }
    static void Read()
    {
        try
        {
            var l = Desktop.Icons() as List<D>; if (l == null) { icons = null; return; }
            var o = new N.RECT[l.Count]; for (int i = 0; i < o.Length; i++) { int x = (int)l[i]["x"], y = (int)l[i]["y"]; o[i] = new N.RECT { L = x, T = y, R = x + (int)l[i]["w"], B = y + (int)l[i]["h"] }; }
            icons = o;
        }
        catch { icons = null; }
    }
    /// Vrai si le point touche le bureau lui-même. Les fenêtres traversées par la souris (widgets, dock) sont ignorées.
    static bool Bare(System.Drawing.Point c) => Screen.PrimaryScreen.Bounds.Contains(c) && Bare(new N.POINT { X = c.X, Y = c.Y });
    static bool Bare(N.POINT p)
    {
        var h = WindowFromPoint(p); if (h == IntPtr.Zero) return false; var top = GetAncestor(h, 2);
        for (int i = 0; i < 60 && top != IntPtr.Zero; i++)
        {
            bool through = (N.GetWindowLongPtr(top, -20).ToInt64() & 0x20) != 0;
            if (!through) { var c = N.Class(top); return c == "Progman" || c == "WorkerW"; }
            do top = N.GetWindow(top, 2); while (top != IntPtr.Zero && !(N.IsWindowVisible(top) && N.GetWindowRect(top, out var r) && p.X >= r.L && p.X < r.R && p.Y >= r.T && p.Y < r.B));
        }
        return false;
    }
    static IntPtr Proc(int code, IntPtr w, IntPtr l)
    {
        int m = (int)w; if (code >= 0 && (m == 0x204 || m == 0x205))
        {
            var e = (MOUSE)Marshal.PtrToStructure(l, typeof(MOUSE)); var p = e.pt;
            if (m == 0x205) { if (ate) { ate = false; Program.Later("deskMenu", new D { ["x"] = p.X, ["y"] = p.Y }); return (IntPtr)1; } }
            else if (on && (N.GetAsyncKeyState(0x10) & 0x8000) == 0)
            {
                var k = icons; bool free = k != null && Screen.PrimaryScreen.Bounds.Contains(p.X, p.Y); if (free) foreach (var r in k) if (p.X >= r.L && p.X < r.R && p.Y >= r.T && p.Y < r.B) { free = false; break; }
                if (free && Bare(p)) { ate = true; return (IntPtr)1; }
            }
        }
        return N.CallNextHookEx(hook, code, w, l);
    }

    // ── Affichage du bureau : mêmes fonctions que le menu de Windows ──
    [ComImport, Guid("6D5140C1-7436-11CE-8034-00AA006009FA"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IServiceProvider { [PreserveSig] int QueryService(ref Guid s, ref Guid i, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
    [ComImport, Guid("000214E2-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellBrowser { void _1(); void _2(); void _3(); void _4(); void _5(); void _6(); void _7(); void _8(); void _9(); void _10(); void _11(); void _12(); [PreserveSig] int QueryActiveShellView([MarshalAs(UnmanagedType.IUnknown)] out object v); }
    [StructLayout(LayoutKind.Sequential)] struct SORT { public Guid fmt; public uint pid; public int dir; }
    [ComImport, Guid("1AF3A467-214F-4298-908E-06B03E0B39F9"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IFolderView2
    {
        void _1(); void _2(); void _3(); void _4(); void _5(); void _6(); void _7(); void _8(); void _9(); void _10(); void _11(); void _12(); void _13(); void _14();
        void _15(); void _16(); void _17(); void _18(); void _19(); void _20(); void _21();
        [PreserveSig] int SetCurrentFolderFlags(uint mask, uint flags); [PreserveSig] int GetCurrentFolderFlags(out uint flags);
        void _24(); [PreserveSig] int SetSortColumns([MarshalAs(UnmanagedType.LPArray)] SORT[] s, int n); void _26(); void _27(); void _28(); void _29(); void _30(); void _31(); void _32();
        [PreserveSig] int SetViewModeAndIconSize(int mode, int size); [PreserveSig] int GetViewModeAndIconSize(out int mode, out int size);
    }
    static IFolderView2 View()
    {
        dynamic sw = Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("9BA05972-F6A8-11CF-A442-00A0C90A8F39"))); object loc = 0, root = Type.Missing; int hw = 0;
        object disp = sw.FindWindowSW(ref loc, ref root, 8, ref hw, 1); if (disp == null) return null;
        var top = new Guid("4C96BE40-915C-11CF-99D3-00AA004AE837"); var ib = typeof(IShellBrowser).GUID; if (((IServiceProvider)disp).QueryService(ref top, ref ib, out var b) != 0) return null;
        return ((IShellBrowser)b).QueryActiveShellView(out var v) == 0 ? v as IFolderView2 : null;
    }
    static IntPtr DefView() { var l = Desktop.IconList(); if (l != IntPtr.Zero) return GetAncestor(l, 1); return IntPtr.Zero; }
    public static object State() { try { var v = View(); if (v == null) return null; v.GetViewModeAndIconSize(out _, out var s); v.GetCurrentFolderFlags(out var f); return new D { ["size"] = s, ["auto"] = (f & 1) != 0, ["grid"] = (f & 4) != 0 }; } catch { return null; } }
    public static bool Do(string op, int x, int y)
    {
        var dv = DefView();
        switch (op)
        {
            case "refresh": return dv != IntPtr.Zero && N.PostMessage(dv, 0x111, (IntPtr)0x7103, IntPtr.Zero);
            case "icons": return dv != IntPtr.Zero && N.PostMessage(dv, 0x111, (IntPtr)0x7402, IntPtr.Zero);
            case "classic": if (dv == IntPtr.Zero) return false; Input.Nudge(); N.SetForegroundWindow(GetAncestor(dv, 2)); return N.PostMessage(dv, 0x7B, Desktop.IconList(), (IntPtr)((y << 16) | (x & 0xFFFF)));
            case "paste": if (dv == IntPtr.Zero) return false; Input.Nudge(); N.SetForegroundWindow(GetAncestor(dv, 2)); for (int i = 0; i < 20; i++) { var c = N.Class(N.GetForegroundWindow()); if (c == "Progman" || c == "WorkerW") { Thread.Sleep(40); return Input.Keys("Ctrl+V"); } Thread.Sleep(20); } return false;
        }
        var v = View(); if (v == null) return false;
        if (op.StartsWith("size:")) return v.SetViewModeAndIconSize(1, int.Parse(op.Substring(5))) == 0;
        if (op == "auto" || op == "grid") { uint bit = op == "auto" ? 1u : 4u; v.GetCurrentFolderFlags(out var f); return v.SetCurrentFolderFlags(bit, (f & bit) ^ bit) == 0; }
        // Nom, taille, type, date de modification : les colonnes standard de l'Explorateur
        var fmt = new Guid("B725F130-47EF-101A-A5F1-02608C9EEBAC"); uint pid = op == "sort:name" ? 10u : op == "sort:size" ? 12u : op == "sort:type" ? 4u : op == "sort:date" ? 14u : 0;
        return pid != 0 && v.SetSortColumns(new[] { new SORT { fmt = fmt, pid = pid, dir = pid == 14 || pid == 12 ? -1 : 1 } }, 1) == 0;
    }
}
