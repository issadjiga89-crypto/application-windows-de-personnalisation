using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;
using D = System.Collections.Generic.Dictionary<string, object>;

static class Wins
{
    static HashSet<long> ignored = new HashSet<long>();
    static readonly Dictionary<uint, KeyValuePair<int, string>> exeCache = new Dictionary<uint, KeyValuePair<int, string>>();
    static N.WinEventProc proc;
    static Timer listTimer, settleTimer;
    static bool moving;
    static IntPtr lastFg;
    static readonly N.PROPERTYKEY AumidKey = new N.PROPERTYKEY("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3", 5);

    public static void SetIgnored(System.Collections.IEnumerable l)
    {
        var s = new HashSet<long>(); foreach (var x in l) s.Add(Convert.ToInt64(x));
        ignored = s; listTimer?.Start();
    }

    public static void Start()
    {
        listTimer = new Timer { Interval = 90 };
        listTimer.Tick += (s, e) => { listTimer.Stop(); Program.Emit("windows", List()); };
        settleTimer = new Timer { Interval = 140 };
        settleTimer.Tick += (s, e) => { settleTimer.Stop(); moving = false; seen = Spot(lastFg); Tell(); Program.Emit("windows", List()); };
        // Fenêtres d'arrière-plan déplacées : la barre et le dock ont besoin de leur position exacte
        restTimer = new Timer { Interval = 350 };
        restTimer.Tick += (s, e) => { restTimer.Stop(); Program.Emit("windows", List()); };
        // Filet de sécurité : certains changements de premier plan n'émettent pas d'événement
        var watch = new Timer { Interval = 1000 };
        watch.Tick += (s, e) => { var h = N.GetForegroundWindow(); if (h != IntPtr.Zero && h != lastFg && !ignored.Contains(h.ToInt64())) { lastFg = h; Tell(); }
            var all = new StringBuilder(); N.EnumWindows((w, p) => { if (IsApp(w)) all.Append(Spot(w)).Append(';'); return true; }, IntPtr.Zero);
            if (all.ToString() != places) { places = all.ToString(); if (!restTimer.Enabled) restTimer.Start(); }
            var spot = Spot(lastFg); if (spot != seen) { seen = spot; if (!settleTimer.Enabled) settleTimer.Start(); } };
        watch.Start();
        dragTimer = new Timer { Interval = 60 }; dragTimer.Tick += (s, e) => WatchDrag(); dragTimer.Start();
        proc = OnEvent;
        N.SetWinEventHook(0x0003, 0x0003, IntPtr.Zero, proc, 0, 0, 0);  // premier plan
        N.SetWinEventHook(0x000A, 0x000B, IntPtr.Zero, proc, 0, 0, 0);  // déplacement
        N.SetWinEventHook(0x0016, 0x0017, IntPtr.Zero, proc, 0, 0, 0);  // réduction
        N.SetWinEventHook(0x8001, 0x8003, IntPtr.Zero, proc, 0, 0, 0);  // destruction, affichage, masquage
        N.SetWinEventHook(0x800B, 0x800C, IntPtr.Zero, proc, 0, 0, 0);  // position, titre
        N.SetWinEventHook(0x8017, 0x8018, IntPtr.Zero, proc, 0, 0, 0);  // bureaux virtuels
    }

    /// Les pastilles d'abord, sans attendre Nacre : les boutons de Windows n'ont pas le temps de se montrer.
    public static void Again() { settleTimer?.Start(); }
    static void Tell() { var f = Foreground(); try { Lights.Show(lastFg, f); } catch (Exception e) { Program.Emit("log", "pastilles : " + e.Message); } Program.Emit("foreground", f); }

    // ── Fenêtre tenue à la souris ──
    static IntPtr dragged, pressed; static N.RECT grip; static Timer dragTimer;
    /// Vrai si la souris tient la barre de titre (et non un bord, qui sert à redimensionner).
    static void Grab(IntPtr h)
    {
        if (dragged != IntPtr.Zero || !IsApp(h) || (N.GetAsyncKeyState(1) & 0x8000) == 0) return;
        var c = Cursor.Position; var f = Frame(h);
        if (c.Y <= f.T + 5 || c.Y >= f.T + 90 || c.X <= f.L + 6 || c.X >= f.R - 6) return;
        dragged = h; Program.Emit("dragStart", h.ToInt64());
    }
    static void Drop() { if (dragged == IntPtr.Zero) return; var h = dragged; dragged = pressed = IntPtr.Zero; Program.Emit("dragEnd", h.ToInt64()); }
    /// Seconde détection, sans événement de Windows : la fenêtre active suit la souris sans changer de taille.
    static void WatchDrag()
    {
        bool down = (N.GetAsyncKeyState(1) & 0x8000) != 0;
        if (!down) { Drop(); pressed = IntPtr.Zero; return; }
        if (dragged != IntPtr.Zero) return; var h = N.GetForegroundWindow(); if (h == IntPtr.Zero || ignored.Contains(h.ToInt64())) return;
        var f = Frame(h); if (pressed != h) { pressed = h; grip = f; return; }
        if (f.W == grip.W && f.H == grip.H && Math.Abs(f.L - grip.L) + Math.Abs(f.T - grip.T) > 12) Grab(h);
    }
    static Timer restTimer; static string seen = "", places = "";
    /// Position et état d'une fenêtre, pour repérer un changement passé sans événement.
    static string Spot(IntPtr h) { if (h == IntPtr.Zero) return ""; var f = Frame(h); return h + "|" + f.L + "|" + f.T + "|" + f.W + "|" + f.H + "|" + N.IsIconic(h) + N.IsZoomed(h); }

    static void OnEvent(IntPtr hook, uint ev, IntPtr h, int obj, int child, uint t, uint time)
    {
        if (obj != 0 || child != 0 || h == IntPtr.Zero) return;
        if (ev == 0x800B)
        {
            if (h != lastFg) { if (!restTimer.Enabled && IsApp(h)) restTimer.Start(); return; }
            moving = true; Lights.Follow(h);
            settleTimer.Stop(); settleTimer.Start();
            return;
        }
        if (ev == 0x000A || ev == 0x000B)
        {
            if (ev == 0x000A) Grab(h); else if (h == dragged) Drop();
        }
        if (ev == 0x0003)
        {
            // Nos propres fenêtres ne comptent pas comme « application active ».
            if (ignored.Contains(h.ToInt64())) return;
            lastFg = h; Tell();
        }
        if (ev == 0x0016 || ev == 0x8001 || ev == 0x8003) Lights.Gone(h);
        if (ev == 0x800C && !IsApp(h)) return;
        if (!listTimer.Enabled) listTimer.Start();
    }

    public static bool IsApp(IntPtr h)
    {
        if (!N.IsWindowVisible(h) || ignored.Contains(h.ToInt64())) return false;
        long ex = N.GetWindowLongPtr(h, -20).ToInt64();
        if ((ex & 0x80) != 0) return false;
        if (N.GetWindow(h, 4) != IntPtr.Zero && (ex & 0x40000) == 0) return false;
        if ((ex & 0x08000000) != 0 && (ex & 0x40000) == 0) return false;
        if (N.DwmGetWindowAttribute(h, 14, out int cloaked, 4) == 0 && cloaked != 0) return false;
        var c = N.Class(h);
        if (c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd") return false;
        return N.Text(h).Length > 0;
    }

    static readonly object exeLock = new object();
    public static string Exe(uint pid) { lock (exeLock) return ExeCore(pid); }
    static string ExeCore(uint pid)
    {
        // Windows réattribue le numéro d'un programme fermé : on ne s'y fie que quelques secondes
        if (exeCache.TryGetValue(pid, out var c) && unchecked(Environment.TickCount - c.Key) < 20000) return c.Value; string s;
        var p = N.OpenProcess(0x1000, false, pid);
        if (p == IntPtr.Zero) return "";
        var sb = new StringBuilder(1024); int n = 1024;
        s = N.QueryFullProcessImageName(p, 0, sb, ref n) ? sb.ToString() : "";
        N.CloseHandle(p);
        if (exeCache.Count > 400) exeCache.Clear();
        exeCache[pid] = new KeyValuePair<int, string>(Environment.TickCount, s);
        return s;
    }
    static string Aumid(IntPtr h)
    {
        try
        {
            var iid = typeof(N.IPropertyStore).GUID;
            if (N.SHGetPropertyStoreForWindow(h, ref iid, out var ps) != 0 || ps == null) return null;
            var s = N.PropStr(ps, AumidKey); Marshal.ReleaseComObject(ps); return s;
        }
        catch { return null; }
    }

    static D Info(IntPtr h)
    {
        N.GetWindowThreadProcessId(h, out var pid);
        bool min = N.IsIconic(h);
        return new D
        {
            ["hwnd"] = h.ToInt64(), ["title"] = N.Text(h), ["exe"] = Exe(pid), ["aumid"] = Aumid(h),
            ["min"] = min, ["max"] = N.IsZoomed(h), ["rect"] = min ? null : R(Frame(h))
        };
    }

    public static List<D> List()
    {
        var l = new List<D>();
        N.EnumWindows((h, p) => { if (IsApp(h)) l.Add(Info(h)); return true; }, IntPtr.Zero);
        return l;
    }

    public static N.RECT Frame(IntPtr h)
    {
        if (N.DwmGetWindowAttribute(h, 9, out N.RECT r, 16) != 0 || r.W == 0) N.GetWindowRect(h, out r);
        return r;
    }
    static D R(N.RECT r) => new D { ["x"] = r.L, ["y"] = r.T, ["w"] = r.W, ["h"] = r.H };

    static bool Flyout(IntPtr h)
    {
        if (h == IntPtr.Zero || N.Class(h) != "Windows.UI.Core.CoreWindow") return false; N.GetWindowThreadProcessId(h, out var pid);
        switch ((System.IO.Path.GetFileName(Exe(pid) ?? "")).ToLowerInvariant()) { case "shellexperiencehost.exe": case "startmenuexperiencehost.exe": case "searchhost.exe": case "searchapp.exe": case "searchui.exe": case "textinputhost.exe": case "shellhost.exe": return true; }
        return false;
    }
    public static D Foreground()
    {
        var h = N.GetForegroundWindow();
        if (h == IntPtr.Zero || ignored.Contains(h.ToInt64())) h = lastFg;
        if (h == IntPtr.Zero || !N.IsWindow(h)) { h = IntPtr.Zero; N.EnumWindows((w, p) => { if (!IsApp(w) || N.IsIconic(w)) return true; h = w; return false; }, IntPtr.Zero); }
        // Batterie, réseau, son, menu Démarrer de Windows : ces panneaux passagers ne sont pas des applications.
        if (Flyout(h)) h = lastFg != IntPtr.Zero && N.IsWindow(lastFg) && !Flyout(lastFg) ? lastFg : N.FindWindow("Progman", null);
        if (h == IntPtr.Zero) return null;
        lastFg = h;
        var cls = N.Class(h);
        bool desktop = cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd";
        var d = Info(h);
        var fr = Frame(h);
        var mi = Mon(h);
        d["desktop"] = desktop; d["app"] = !desktop && IsApp(h); d["rect"] = R(fr);
        d["fullscreen"] = !desktop && !N.IsIconic(h) && fr.L <= mi.rcMonitor.L && fr.T <= mi.rcMonitor.T && fr.R >= mi.rcMonitor.R && fr.B >= mi.rcMonitor.B
                          && (N.GetWindowLongPtr(h, -16).ToInt64() & 0xC00000) != 0xC00000 && !(N.IsZoomed(h) && (N.GetWindowLongPtr(h, -16).ToInt64() & 0x40000) != 0);
        // Boutons système : zone réelle communiquée par le gestionnaire de fenêtres
        long style = N.GetWindowLongPtr(h, -16).ToInt64();
        // Petite fenêtre (question, message) : elle ne sait que se fermer. On ne touche pas à celles dont la croix est grisée.
        bool solo = (style & 0x30000) == 0; if (solo) { var me = N.GetSystemMenu(h, false); solo = (style & 0xC00000) == 0xC00000 && (N.GetWindowLongPtr(h, -20).ToInt64() & 0x80) == 0 && (me == IntPtr.Zero || (N.GetMenuState(me, 0xF060, 0) is var g && (g == 0xFFFFFFFF || (g & 3) == 0))); }
        if (!desktop && !N.IsIconic(h) && (style & 0x80000) != 0 && ((style & 0x30000) != 0 || solo))
        {
            if (solo) d["solo"] = true;
            N.GetWindowRect(h, out var wr); N.RECT c;
            if (N.DwmGetWindowAttribute(h, 5, out N.RECT cb, 16) == 0 && cb.W > 24 && cb.H > 8) c = new N.RECT { L = wr.L + cb.L, T = Math.Max(wr.T + cb.T, fr.T), R = Math.Min(wr.L + cb.R, fr.R), B = wr.T + cb.B };
            else
            {
                // Chrome, Discord et d'autres dessinent leur barre eux-mêmes : trois boutons de taille standard, en haut à droite
                double z = 1; try { z = N.GetDpiForWindow(h) / 96.0; } catch { } if (z < 1) z = 1;
                c = new N.RECT { L = fr.R - (int)((solo ? 46 : 138) * z), T = fr.T + 1, R = fr.R - 1, B = fr.T + (int)(30 * z) };
            }
            var dc = N.GetDC(IntPtr.Zero);
            uint px = N.GetPixel(dc, c.L - 6, c.T + c.H / 2);
            N.ReleaseDC(IntPtr.Zero, dc);
            d["caption"] = R(c);
            d["captionColor"] = px == 0xFFFFFFFF ? "#202020" : $"#{px & 255:x2}{(px >> 8) & 255:x2}{(px >> 16) & 255:x2}";
            d["canMax"] = (style & 0x10000) != 0; d["canMin"] = (style & 0x20000) != 0;
        }
        return d;
    }

    static N.MONITORINFO Mon(IntPtr h)
    {
        var mi = new N.MONITORINFO { cbSize = Marshal.SizeOf(typeof(N.MONITORINFO)) };
        N.GetMonitorInfo(N.MonitorFromWindow(h, 2), ref mi);
        return mi;
    }

    /// Demande la réouverture et attend le résultat. Sur un PC chargé, une application peut mettre plusieurs secondes
    /// à relire sa mémoire : on patiente, en essayant tour à tour les trois chemins que Windows accepte.
    static bool Unminimize(IntPtr h, int ms = 6000)
    {
        if (!N.IsIconic(h)) return true;
        N.ShowWindowAsync(h, 9);
        for (int t = 0; t < ms; t += 25)
        {
            if (!N.IsIconic(h)) return true;
            if (t == 700) new System.Threading.Thread(() => N.SwitchToThisWindow(h, true)) { IsBackground = true }.Start(); // même chemin qu'Alt + Tab
            if (t == 2000) N.PostMessage(h, 0x0112, (IntPtr)0xF120, IntPtr.Zero);                                              // demande classique
            System.Threading.Thread.Sleep(25);
        }
        return !N.IsIconic(h);
    }
    /// Met la fenêtre (ou la boîte de dialogue qui la bloque) devant les autres.
    static bool Front(IntPtr h)
    {
        var pop = N.GetLastActivePopup(h); if (pop != IntPtr.Zero && pop != h && N.IsWindowVisible(pop)) h = pop;
        if (N.GetForegroundWindow() == h) return true;
        // Windows n'accorde le premier plan qu'au programme ayant reçu la dernière action : on en émet une, neutre.
        Input.Nudge();
        if (N.SetForegroundWindow(h) && N.GetForegroundWindow() == h) return true;
        var fgw = N.GetForegroundWindow(); if ((fgw != IntPtr.Zero && !N.Answers(fgw)) || !N.Answers(h)) { new System.Threading.Thread(() => N.SwitchToThisWindow(h, true)) { IsBackground = true }.Start(); System.Threading.Thread.Sleep(80); return N.GetForegroundWindow() == h; }
        uint me = N.GetCurrentThreadId(), other = N.GetWindowThreadProcessId(fgw, out _);
        N.AttachThreadInput(me, other, true);
        N.BringWindowToTop(h); N.SetForegroundWindow(h);
        N.AttachThreadInput(me, other, false);
        if (N.GetForegroundWindow() == h) return true;
        // Dernier recours : au moins visible au-dessus des autres, même sans le clavier
        N.SetWindowPos(h, new IntPtr(-1), 0, 0, 0, 0, 0x4053); N.SetWindowPos(h, new IntPtr(-2), 0, 0, 0, 0, 0x4053);
        return false;
    }
    /// Une fenêtre rouverte hors de tout écran (écran débranché, mauvaise position gardée) est ramenée.
    static void OnScreen(IntPtr h)
    {
        if (N.IsZoomed(h) || N.IsIconic(h)) return; var f = Frame(h); var r = new Rectangle(f.L, f.T, Math.Max(1, f.W), Math.Max(1, f.H));
        foreach (var sc in Screen.AllScreens) { var i = Rectangle.Intersect(r, sc.WorkingArea); if (i.Width >= Math.Min(90, r.Width) && i.Height >= Math.Min(40, r.Height)) return; }
        var w = Screen.PrimaryScreen.WorkingArea; N.SetWindowPos(h, IntPtr.Zero, w.Left + Math.Max(0, (w.Width - f.W) / 2), w.Top + Math.Max(0, (w.Height - f.H) / 2), 0, 0, 0x4055);
    }
    /// Affiche une fenêtre et dit ce qui s'est réellement passé.
    public static D Show(IntPtr h, bool quiet)
    {
        if (!N.IsWindow(h)) return new D { ["ok"] = false, ["why"] = "fermee" };
        if (N.IsIconic(h)) { bool up = false; Quiet(quiet, () => up = Unminimize(h, 900)); if (!up) up = Unminimize(h); if (!up) return new D { ["ok"] = false, ["why"] = N.Answers(h) ? "reduite" : "bloquee" }; }
        if (!N.IsWindowVisible(h)) N.ShowWindowAsync(h, 5);
        OnScreen(h); bool front = false; for (int i = 0; i < 4 && !(front = Front(h)); i++) System.Threading.Thread.Sleep(70);
        return new D { ["ok"] = true, ["front"] = front };
    }
    public static bool Activate(IntPtr h) { var r = Show(h, false); if (!(bool)r["ok"]) throw new Exception((string)r["why"]); return true; }
    /// État du moment, lu directement : la liste envoyée par événements peut avoir un léger retard.
    public static object Look(System.Collections.IEnumerable l)
    {
        var o = new List<D>(); var f = N.GetForegroundWindow(); if (ignored.Contains(f.ToInt64())) f = lastFg;
        foreach (var x in l) { var h = new IntPtr(Convert.ToInt64(x)); bool on = N.IsWindow(h); o.Add(new D { ["hwnd"] = h.ToInt64(), ["on"] = on, ["min"] = on && N.IsIconic(h), ["fg"] = h == f, ["shown"] = on && IsApp(h) }); }
        return o;
    }
    /// Après un ordre donné par Nacre, la liste est relue tout de suite, sans attendre un événement de Windows.
    public static void Refresh() { Program.Ui.BeginInvoke((Action)(() => { listTimer.Stop(); listTimer.Start(); })); }
    /// Secours : rouvre toutes les fenêtres réduites. Renvoie le nombre de fenêtres rouvertes.
    public static int RestoreAll()
    {
        var l = new List<IntPtr>(); N.EnumWindows((h, p) => { if (IsApp(h) && N.IsIconic(h)) l.Add(h); return true; }, IntPtr.Zero);
        int n = 0; foreach (var h in l) N.ShowWindowAsync(h, 9); foreach (var h in l) if (Unminimize(h, 2500)) n++; return n;
    }

    static int elevated = -1;
    static bool Elevated(IntPtr process, bool ifDenied)
    {
        if (!N.OpenProcessToken(process, 8, out var t)) return ifDenied;
        try { return N.GetTokenInformation(t, 20, out int v, 4, out _) && v != 0; } finally { N.CloseHandle(t); }
    }
    /// Windows interdit de piloter une application lancée en administrateur : mieux vaut le dire que d'échouer en silence.
    public static void Guard(IntPtr h)
    {
        if (elevated < 0) elevated = Elevated(N.GetCurrentProcess(), false) ? 1 : 0;
        if (elevated == 1 || h == IntPtr.Zero) return;
        N.GetWindowThreadProcessId(h, out var pid);
        var p = N.OpenProcess(0x1000, false, pid);
        if (p == IntPtr.Zero) throw new Exception("admin");
        try { if (Elevated(p, true)) throw new Exception("admin"); } finally { N.CloseHandle(p); }
    }
    /// Envoie une combinaison à une fenêtre précise, une fois qu'elle est vraiment au premier plan.
    public static bool KeysTo(IntPtr h, string combo)
    {
        if (!N.IsWindow(h)) return false;
        Guard(h);
        for (int i = 0; i < 25; i++)
        {
            if (N.GetForegroundWindow() == h) { System.Threading.Thread.Sleep(40); return Input.Keys(combo); }
            if (i % 8 == 0) Activate(h);
            System.Threading.Thread.Sleep(20);
        }
        return false;
    }
    /// Ramène dans l'écran une fenêtre qui en déborde. `top` : hauteur de la barre de menus.
    public static bool Fit(IntPtr h, int top, int gap)
    {
        if (!IsApp(h) || N.IsZoomed(h) || N.IsIconic(h)) return false;
        var mi = Mon(h); var wa = mi.rcWork; var fr = Frame(h); N.GetWindowRect(h, out var wr);
        if (mi.rcMonitor.L == 0 && mi.rcMonitor.T == 0) wa.T = Math.Max(wa.T, mi.rcMonitor.T + top);
        if (fr.L >= wa.L - 8 && fr.T >= wa.T - 2 && fr.R <= wa.R + 8 && fr.B <= wa.B + 8) return false;
        bool sizable = (N.GetWindowLongPtr(h, -16).ToInt64() & 0x40000) != 0;
        int w = fr.W, hh = fr.H;
        if (sizable) { w = Math.Min(w, wa.W - 2 * gap); hh = Math.Min(hh, wa.H - 2 * gap); }
        int x = w > wa.W ? wa.L : Math.Max(wa.L, Math.Min(fr.L, wa.R - w)), y = hh > wa.H ? wa.T : Math.Max(wa.T, Math.Min(fr.T, wa.B - hh));
        if (sizable && w < fr.W) x = wa.L + (wa.W - w) / 2;
        if (sizable && hh < fr.H) y = wa.T + (wa.H - hh) / 2;
        return N.SetWindowPos(h, IntPtr.Zero, x - (fr.L - wr.L), y - (fr.T - wr.T), w + wr.W - fr.W, hh + wr.H - fr.H, 0x4014);
    }

    /// Exécute une action sans l'animation Windows (on joue la nôtre à la place).
    static void Quiet(bool quiet, Action a)
    {
        var ai = new N.ANIMATIONINFO { cbSize = 8 };
        bool had = quiet && N.SystemParametersInfo(0x48, 8, ref ai, 0) && ai.iMinAnimate != 0;
        if (had) { ai.iMinAnimate = 0; N.SystemParametersInfo(0x49, 8, ref ai, 0); }
        try { a(); }
        finally { if (had) { ai.iMinAnimate = 1; N.SystemParametersInfo(0x49, 8, ref ai, 0); } }
    }
    public static bool Minimize(IntPtr h, bool quiet) { Quiet(quiet, () => { N.ShowWindowAsync(h, 6); for (int i = 0; i < 20 && !N.IsIconic(h); i++) System.Threading.Thread.Sleep(15); }); return N.IsIconic(h); }

    public static bool Snap(IntPtr h, string zone, int gap)
    {
        if (h == IntPtr.Zero) { var f = N.GetForegroundWindow(); h = ignored.Contains(f.ToInt64()) ? lastFg : f; }
        if (!IsApp(h)) return false;
        Guard(h);
        if (zone == "max") { N.ShowWindowAsync(h, N.IsZoomed(h) ? 9 : 3); return true; }
        if (zone == "min") { N.ShowWindowAsync(h, 6); return true; }
        if (zone == "close") return N.PostMessage(h, 0x0112, (IntPtr)0xF060, IntPtr.Zero);
        var cur = Mon(h); var wa = cur.rcWork;
        if (N.IsZoomed(h) || N.IsIconic(h)) { N.ShowWindowAsync(h, 9); for (int i = 0; i < 25 && (N.IsZoomed(h) || N.IsIconic(h)); i++) System.Threading.Thread.Sleep(15); }
        N.GetWindowRect(h, out var wr); var fr = Frame(h);
        if (zone == "next" || zone == "prev")
        {
            var scr = Screen.AllScreens; if (scr.Length < 2) return false;
            int i = Array.FindIndex(scr, s => s.Bounds.Left == cur.rcMonitor.L && s.Bounds.Top == cur.rcMonitor.T);
            var t = scr[(i + (zone == "next" ? 1 : scr.Length - 1)) % scr.Length].WorkingArea;
            double fx = (fr.L - wa.L) / (double)wa.W, fy = (fr.T - wa.T) / (double)wa.H;
            N.SetWindowPos(h, IntPtr.Zero, t.Left + (int)(fx * t.Width), t.Top + (int)(fy * t.Height), (int)(wr.W * (double)t.Width / wa.W), (int)(wr.H * (double)t.Height / wa.H), 0x4014);
            return true;
        }
        double x, y, w, hh;
        switch (zone)
        {
            case "left": x = 0; y = 0; w = .5; hh = 1; break;
            case "right": x = .5; y = 0; w = .5; hh = 1; break;
            case "top": x = 0; y = 0; w = 1; hh = .5; break;
            case "bottom": x = 0; y = .5; w = 1; hh = .5; break;
            case "tl": x = 0; y = 0; w = .5; hh = .5; break;
            case "tr": x = .5; y = 0; w = .5; hh = .5; break;
            case "bl": x = 0; y = .5; w = .5; hh = .5; break;
            case "br": x = .5; y = .5; w = .5; hh = .5; break;
            case "third1": x = 0; y = 0; w = 1 / 3.0; hh = 1; break;
            case "third2": x = 1 / 3.0; y = 0; w = 1 / 3.0; hh = 1; break;
            case "third3": x = 2 / 3.0; y = 0; w = 1 / 3.0; hh = 1; break;
            case "almost": x = .06; y = .05; w = .88; hh = .9; break;
            case "center": x = (1 - fr.W / (double)wa.W) / 2; y = (1 - fr.H / (double)wa.H) / 2; w = fr.W / (double)wa.W; hh = fr.H / (double)wa.H; gap = 0; break;
            default:
                // « frac:x,y,l,h » en millièmes de l'écran : une case d'une disposition
                var p = zone != null && zone.StartsWith("frac:") ? zone.Substring(5).Split(',') : new string[0]; if (p.Length != 4) return false;
                var q = new double[4]; for (int i = 0; i < 4; i++) { if (!int.TryParse(p[i], out var v) || v < 0 || v > 1000) return false; q[i] = v / 1000.0; }
                x = q[0]; y = q[1]; w = q[2]; hh = q[3]; if (w < .05 || hh < .05) return false; break;
        }
        double g = gap / 2.0;
        double L = wa.L + g + x * (wa.W - gap) + g, T = wa.T + g + y * (wa.H - gap) + g;
        double W = w * (wa.W - gap) - gap, Hh = hh * (wa.H - gap) - gap;
        // Compense le cadre invisible autour des fenêtres
        int ml = fr.L - wr.L, mt = fr.T - wr.T, mr = wr.R - fr.R, mb = wr.B - fr.B;
        return N.SetWindowPos(h, IntPtr.Zero, (int)Math.Round(L) - ml, (int)Math.Round(T) - mt, (int)Math.Round(W) + ml + mr, (int)Math.Round(Hh) + mt + mb, 0x4014);
    }

    public static object Capture(IntPtr h, int max)
    {
        if (!N.IsWindow(h) || N.IsIconic(h) || !N.Answers(h)) return null; // une application bloquée nous bloquerait aussi
        N.GetWindowRect(h, out var wr); var fr = Frame(h);
        if (wr.W < 2 || wr.H < 2 || fr.W < 2 || fr.H < 2) return null;
        using (var bmp = new Bitmap(wr.W, wr.H, PixelFormat.Format32bppRgb))
        {
            using (var g = Graphics.FromImage(bmp)) { var dc = g.GetHdc(); N.PrintWindow(h, dc, 2); g.ReleaseHdc(dc); }
            double s = max > 0 ? Math.Min(1, max / (double)Math.Max(fr.W, fr.H)) : 1;
            using (var o = new Bitmap(Math.Max(1, (int)(fr.W * s)), Math.Max(1, (int)(fr.H * s)), PixelFormat.Format24bppRgb))
            {
                using (var g = Graphics.FromImage(o))
                    g.DrawImage(bmp, new Rectangle(0, 0, o.Width, o.Height), new Rectangle(fr.L - wr.L, fr.T - wr.T, fr.W, fr.H), GraphicsUnit.Pixel);
                return new D { ["rect"] = R(fr), ["img"] = Img.Jpeg(o, 86) };
            }
        }
    }
}

static class Img
{
    static readonly ImageCodecInfo jpg = Array.Find(ImageCodecInfo.GetImageEncoders(), c => c.MimeType == "image/jpeg");
    public static string Jpeg(Bitmap b, long q)
    {
        using (var ms = new MemoryStream())
        using (var p = new EncoderParameters(1))
        {
            p.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, q);
            b.Save(ms, jpg, p);
            return "data:image/jpeg;base64," + Convert.ToBase64String(ms.ToArray());
        }
    }
    public static string Png(Bitmap b) { using (var ms = new MemoryStream()) { b.Save(ms, ImageFormat.Png); return Convert.ToBase64String(ms.ToArray()); } }
}
