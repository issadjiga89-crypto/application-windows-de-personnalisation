using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

static class Desktop
{
    static readonly string StateFile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Nacre", "taskbar.state");
    static bool hidden; static int original = -1; static Timer guard;
    static readonly Dictionary<uint, AppBar> bars = new Dictionary<uint, AppBar>();
    static MsgWindow msg;

    public static void Start()
    {
        guard = new Timer { Interval = 700 };
        guard.Tick += (s, e) => { if (hidden) foreach (var h in Trays()) if (N.IsWindowVisible(h)) N.ShowWindow(h, 0); if (Shifted && tries < 3 && ++wait % 4 == 0) PlaceIcons(); };
        msg = new MsgWindow();
    }

    class MsgWindow : NativeWindow
    {
        readonly uint created = N.RegisterWindowMessage("TaskbarCreated");
        public MsgWindow() { CreateHandle(new CreateParams { Caption = "NacreHost", Style = unchecked((int)0x80000000), ExStyle = 0x80 }); }
        protected override void WndProc(ref Message m)
        {
            // L'Explorateur Windows a redémarré : on remet tout en place
            if (m.Msg == created && created != 0)
            {
                if (hidden) { hidden = false; Taskbar(true); }
                foreach (var b in bars.Values) b.ReRegister();
                Program.Emit("explorerRestarted", null);
            }
            base.WndProc(ref m);
        }
    }

    // ── Icônes du bureau : décalées sous la barre de menus, sans toucher à la place laissée aux fenêtres ──
    static int iconsTop, iconsBottom; static bool Shifted => iconsTop > 0 || iconsBottom > 0;
    public static IntPtr IconList()
    {
        var pm = N.FindWindow("Progman", null);
        var dv = pm == IntPtr.Zero ? IntPtr.Zero : N.FindWindowEx(pm, IntPtr.Zero, "SHELLDLL_DefView", null);
        if (dv == IntPtr.Zero) { var ww = IntPtr.Zero; while (dv == IntPtr.Zero && (ww = N.FindWindowEx(IntPtr.Zero, ww, "WorkerW", null)) != IntPtr.Zero) dv = N.FindWindowEx(ww, IntPtr.Zero, "SHELLDLL_DefView", null); }
        return dv == IntPtr.Zero ? IntPtr.Zero : N.FindWindowEx(dv, IntPtr.Zero, "SysListView32", null);
    }
    static void PlaceIcons()
    {
        var l = IconList(); if (l == IntPtr.Zero) return;
        N.GetWindowRect(l, out var r); var v = SystemInformation.VirtualScreen;
        if (r.T == v.Top + iconsTop && r.B == v.Bottom - iconsBottom) { tries = 3; return; }
        tries++;
        if (Shifted && tries >= 3)
        {
            // Windows garde ses icônes où il veut : on les lui rend, une fois pour toutes, au lieu d'insister.
            iconsTop = iconsBottom = 0; refused = true; Program.Emit("log", "icônes du bureau : décalage refusé, abandonné");
        }
        N.SetWindowPos(l, IntPtr.Zero, 0, iconsTop, v.Width, v.Height - iconsTop - iconsBottom, 0x4014);
    }
    static int tries, wait; static bool refused;
    public static bool IconsTop(int top, int bottom)
    {
        top = Math.Max(0, Math.Min(200, top)); bottom = Math.Max(0, Math.Min(260, bottom)); bool on = top > 0 || bottom > 0;
        if (refused && on) return false; if (!on && !Shifted) return true;
        iconsTop = top; iconsBottom = bottom; tries = on ? 0 : 3; PlaceIcons(); if (Shifted) guard.Start(); return true;
    }
    /// Appelée depuis un autre fil quand le moteur ne répond plus.
    public static void Emergency() { foreach (var h in Trays()) N.ShowWindowAsync(h, 5); }
    /// Dernier recours avant de quitter de force : la barre des tâches, avec son réglage d'origine.
    public static void Rescue() { if (!hidden) return; Emergency(); if (original >= 0) SetState(original); try { File.Delete(StateFile); } catch { } }

    static List<IntPtr> Trays()
    {
        var l = new List<IntPtr>(); var h = N.FindWindow("Shell_TrayWnd", null); if (h != IntPtr.Zero) l.Add(h);
        h = IntPtr.Zero; while ((h = N.FindWindowEx(IntPtr.Zero, h, "Shell_SecondaryTrayWnd", null)) != IntPtr.Zero) l.Add(h);
        return l;
    }
    static int GetState() { var d = Abd(IntPtr.Zero); return (int)N.SHAppBarMessage(4, ref d); }
    static void SetState(int s) { var d = Abd(N.FindWindow("Shell_TrayWnd", null)); d.lParam = (IntPtr)s; N.SHAppBarMessage(10, ref d); }
    static N.APPBARDATA Abd(IntPtr h) => new N.APPBARDATA { cbSize = Marshal.SizeOf(typeof(N.APPBARDATA)), hWnd = h };

    public static bool Taskbar(bool hide)
    {
        if (hide == hidden) return true;
        if (hide)
        {
            if (File.Exists(StateFile) && int.TryParse(File.ReadAllText(StateFile), out var saved)) original = saved;
            else
            {
                original = GetState();
                Directory.CreateDirectory(Path.GetDirectoryName(StateFile)); File.WriteAllText(StateFile, original.ToString());
            }
            SetState(original | 1);
            foreach (var h in Trays()) N.ShowWindow(h, 0);
            hidden = true; guard.Start();
        }
        else
        {
            hidden = false; if (!Shifted) guard.Stop();
            foreach (var h in Trays()) N.ShowWindow(h, 5);
            if (original >= 0) SetState(original);
            try { File.Delete(StateFile); } catch { }
        }
        return true;
    }
    // ── Icônes du bureau rangées dans les boîtes de Nacre : Windows cesse de les dessiner, les fichiers ne bougent pas ──
    static readonly string IconsFile = Path.Combine(Path.GetDirectoryName(StateFile), "icones.state"); static bool stowed;
    public static bool DeskIcons(bool show)
    {
        var l = IconList(); if (l == IntPtr.Zero) return false; bool vis = N.IsWindowVisible(l);
        if (!show)
        {
            // Cachées par la personne elle-même avant nous : on ne les rendra pas à sa place
            if (!vis) return true;
            Directory.CreateDirectory(Path.GetDirectoryName(IconsFile)); File.WriteAllText(IconsFile, "1"); stowed = true;
        }
        else { if (!stowed && !File.Exists(IconsFile)) return true; stowed = false; try { File.Delete(IconsFile); } catch { } if (vis) return true; }
        return N.PostMessage(N.GetParent(l), 0x111, (IntPtr)0x7402, IntPtr.Zero);
    }
    public static void Restore()
    {
        try { if (stowed) DeskIcons(true); } catch { }
        // La barre d'abord ; chaque étape est isolée pour qu'un échec n'empêche pas les suivantes.
        try { if (hidden) Taskbar(false); } catch { }
        try { if (Shifted) IconsTop(0, 0); } catch { }
        foreach (var b in new List<AppBar>(bars.Values)) try { b.Remove(); } catch { }
        bars.Clear();
        try { RefreshDesktop(); } catch { }
    }
    public static void RestoreFromFile()
    {
        try { if (File.Exists(IconsFile)) DeskIcons(true); } catch { }
        if (!File.Exists(StateFile)) return;
        int.TryParse(File.ReadAllText(StateFile), out var s);
        foreach (var h in Trays()) N.ShowWindow(h, 5);
        SetState(s); try { File.Delete(StateFile); } catch { }
        try { PlaceIcons(); } catch { }
        RefreshDesktop();
    }

    // ── Espace réservé à la barre de menus et au dock ──
    public static bool Reserve(int top, int bottom, int left, int right)
    {
        Set(1, top); Set(3, bottom); Set(0, left); Set(2, right);
        return true;
    }
    static void Set(uint edge, int size)
    {
        bars.TryGetValue(edge, out var b);
        if (size <= 0) { if (b != null) { b.Remove(); bars.Remove(edge); } return; }
        if (b == null) bars[edge] = b = new AppBar(edge);
        b.Resize(size);
    }

    class AppBar : NativeWindow
    {
        readonly uint edge, cb; int size; bool reg, busy;
        public AppBar(uint e)
        {
            edge = e; cb = N.RegisterWindowMessage("NacreAppBar");
            CreateHandle(new CreateParams { Caption = "NacreAppBar", Style = unchecked((int)0x80000000), ExStyle = 0x080800A0 });
            N.SetLayeredWindowAttributes(Handle, 0, 0, 2);
            Register();
        }
        void Register() { var d = Abd(Handle); d.uCallbackMessage = cb; N.SHAppBarMessage(0, ref d); reg = true; }
        public void ReRegister() { Register(); Place(); }
        public void Resize(int s) { if (s == size) return; size = s; Place(); }
        void Place()
        {
            if (!reg || busy) return; busy = true;
            var b = Screen.PrimaryScreen.Bounds; var d = Abd(Handle); d.uEdge = edge;
            d.rc = new N.RECT { L = b.Left, T = b.Top, R = b.Right, B = b.Bottom };
            Cut(ref d.rc); N.SHAppBarMessage(2, ref d);
            Cut(ref d.rc); N.SHAppBarMessage(3, ref d);
            N.SetWindowPos(Handle, (IntPtr)1, d.rc.L, d.rc.T, d.rc.W, d.rc.H, 0x0050);
            busy = false;
        }
        void Cut(ref N.RECT r)
        {
            if (edge == 1) r.B = r.T + size; else if (edge == 3) r.T = r.B - size; else if (edge == 0) r.R = r.L + size; else r.L = r.R - size;
        }
        public void Remove() { if (reg) { var d = Abd(Handle); N.SHAppBarMessage(1, ref d); reg = false; } DestroyHandle(); }
        protected override void WndProc(ref Message m) { if (reg && m.Msg == cb && (int)m.WParam == 1) Place(); base.WndProc(ref m); }
    }

    // ── Fond d'écran animé : on glisse notre fenêtre derrière les icônes du bureau ──
    public static object Attach(IntPtr h, int x, int y, int w, int hh)
    {
        var progman = N.FindWindow("Progman", null);
        if (progman == IntPtr.Zero) return "absent";
        N.SendMessageTimeout(progman, 0x052C, (IntPtr)0xD, (IntPtr)1, 0, 1000, out _);
        long st = N.GetWindowLongPtr(h, -16).ToInt64();
        IntPtr parent = IntPtr.Zero, defView = N.FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
        bool raised = (N.GetWindowLongPtr(progman, -20).ToInt64() & 0x00200000) != 0; // Windows 11 24H2 et suivants
        string mode;
        if (raised && defView != IntPtr.Zero)
        {
            parent = progman; mode = "24h2";
            N.SetWindowLongPtr(h, -16, (IntPtr)((st & ~0x80000000L) | 0x40000000));
            N.SetWindowLongPtr(h, -20, (IntPtr)(N.GetWindowLongPtr(h, -20).ToInt64() | 0x80000));
            N.SetLayeredWindowAttributes(h, 0, 255, 2);
        }
        else
        {
            N.EnumWindows((t, l) =>
            {
                if (N.FindWindowEx(t, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero)
                {
                    var ww = N.FindWindowEx(IntPtr.Zero, t, "WorkerW", null);
                    if (ww == IntPtr.Zero) for (ww = N.GetWindow(t, 2); ww != IntPtr.Zero && N.Class(ww) != "WorkerW";) ww = N.GetWindow(ww, 2);
                    if (ww != IntPtr.Zero && N.FindWindowEx(ww, IntPtr.Zero, "SHELLDLL_DefView", null) == IntPtr.Zero) parent = ww;
                }
                return true;
            }, IntPtr.Zero);
            mode = "workerw";
            if (parent == IntPtr.Zero) return "absent";
            N.ShowWindow(parent, 5);
            N.SetWindowLongPtr(h, -16, (IntPtr)((st & ~0x80000000L) | 0x40000000));
        }
        N.SetParent(h, parent);
        N.GetWindowRect(parent, out var pr);
        N.SetWindowPos(h, raised ? defView : IntPtr.Zero, x - pr.L, y - pr.T, w, hh, 0x0050);
        if (raised)
        {
            var ww = N.FindWindowEx(progman, IntPtr.Zero, "WorkerW", null);
            if (ww != IntPtr.Zero) N.SetWindowPos(ww, (IntPtr)1, 0, 0, 0, 0, 0x0013);
        }
        return mode;
    }
    /// Couche des widgets : posée sur le bureau, sous toutes les fenêtres, et conservée par « Afficher le bureau ».
    public static bool WidgetLayer(IntPtr h)
    {
        var pm = N.FindWindow("Progman", null); if (pm != IntPtr.Zero && N.GetWindow(h, 4) != pm) N.SetWindowLongPtr(h, -8, pm);
        return N.SetWindowPos(h, (IntPtr)1, 0, 0, 0, 0, 0x4013);
    }
    [DllImport("kernel32")] static extern IntPtr VirtualAllocEx(IntPtr p, IntPtr a, IntPtr n, uint t, uint f);
    [DllImport("kernel32")] static extern bool VirtualFreeEx(IntPtr p, IntPtr a, IntPtr n, uint t);
    [DllImport("kernel32")] static extern bool ReadProcessMemory(IntPtr p, IntPtr a, byte[] b, IntPtr n, out IntPtr r);
    /// Place occupée par chaque icône du bureau, en pixels d'écran. Lecture seule : aucune icône n'est déplacée.
    public static object Icons()
    {
        var o = new List<Dictionary<string, object>>(); var l = IconList(); if (l == IntPtr.Zero || !N.IsWindowVisible(l)) return o;
        if (N.SendMessageTimeout(l, 0x1004, IntPtr.Zero, IntPtr.Zero, 2, 500, out var cnt) == IntPtr.Zero) return null; int n = Math.Min(400, (int)cnt); if (n < 1) return o;
        N.GetWindowThreadProcessId(l, out var pid); var p = N.OpenProcess(0x1000 | 0x8 | 0x10 | 0x20, false, pid); if (p == IntPtr.Zero) return null;
        // Une case neuve par icône : à zéro, elle demande le rectangle complet, dessin et nom compris
        var mem = VirtualAllocEx(p, IntPtr.Zero, (IntPtr)(16 * n), 0x3000, 4);
        try
        {
            if (mem == IntPtr.Zero) return null; N.GetWindowRect(l, out var w);
            for (int i = 0; i < n; i++) if (N.SendMessageTimeout(l, 0x100E, (IntPtr)i, mem + 16 * i, 2, 300, out _) == IntPtr.Zero) return null;
            var b = new byte[16 * n]; if (!ReadProcessMemory(p, mem, b, (IntPtr)b.Length, out _)) return null;
            for (int i = 0; i < n; i++) { int L = BitConverter.ToInt32(b, 16 * i), T = BitConverter.ToInt32(b, 16 * i + 4), R = BitConverter.ToInt32(b, 16 * i + 8), B = BitConverter.ToInt32(b, 16 * i + 12); if (R > L && B > T) o.Add(new Dictionary<string, object> { ["x"] = w.L + L, ["y"] = w.T + T, ["w"] = R - L, ["h"] = B - T }); }
        }
        finally { if (mem != IntPtr.Zero) VirtualFreeEx(p, mem, IntPtr.Zero, 0x8000); N.CloseHandle(p); }
        return o;
    }
    public static string CurrentWallpaper() { var s = new StringBuilder(520); N.SystemParametersInfo(0x73, 520, s, 0); return s.ToString(); }
    public static void RefreshDesktop() { var w = CurrentWallpaper(); if (!string.IsNullOrEmpty(w)) N.SystemParametersInfo(20, 0, w, 2); }

    /// Ce qui se trouve réellement derrière la barre ou le dock. Leur fenêtre s'exclut elle-même des captures ;
    /// si Windows ne l'a pas fait, on renonce, pour ne jamais photographier notre propre verre.
    public static object Behind(IntPtr own, int x, int y, int w, int h, long last)
    {
        if (w < 2 || h < 2 || !N.GetWindowDisplayAffinity(own, out var a) || a != 0x11) return new Dictionary<string, object> { ["no"] = true };
        N.DwmFlush();
        using (var b = new Bitmap(w, h, PixelFormat.Format24bppRgb))
        {
            using (var g = Graphics.FromImage(b)) g.CopyFromScreen(x, y, 0, 0, new Size(w, h));
            long sum = 17; var d = b.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, b.PixelFormat);
            try { for (int j = 0; j < h; j += 2) for (int i = 0; i < w - 1; i += 5) sum = (sum * 31 + (Marshal.ReadInt32(d.Scan0, j * d.Stride + i * 3) & 0xF8F8F8)) & 0xFFFFFFFFFFFF; } finally { b.UnlockBits(d); }
            return sum == last ? new Dictionary<string, object> { ["h"] = sum } : new Dictionary<string, object> { ["h"] = sum, ["img"] = Img.Jpeg(b, 82) };
        }
    }
    public static object Capture(int x, int y, int w, int h, int div)
    {
        if (w < 2 || h < 2) return null;
        using (var b = new Bitmap(w, h, PixelFormat.Format24bppRgb))
        {
            using (var g = Graphics.FromImage(b)) g.CopyFromScreen(x, y, 0, 0, new Size(w, h));
            if (div <= 1) return Img.Jpeg(b, 85);
            using (var s = new Bitmap(Math.Max(1, w / div), Math.Max(1, h / div), PixelFormat.Format24bppRgb))
            {
                using (var g = Graphics.FromImage(s)) { g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.Bilinear; g.DrawImage(b, 0, 0, s.Width, s.Height); }
                return Img.Jpeg(s, 85);
            }
        }
    }
}
