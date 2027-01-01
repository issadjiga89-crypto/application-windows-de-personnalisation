using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using D = System.Collections.Generic.Dictionary<string, object>;

/// Pastilles jaune, verte et rouge, posées sur les trois boutons de la fenêtre active. Le moteur les dessine et les déplace
/// lui-même : elles suivent la fenêtre pendant qu'on la tient, au lieu de disparaître puis de revenir après coup.
/// Elles vivent sur leur propre fil : même quand le moteur est occupé ailleurs, elles restent collées à la fenêtre.
static class Lights
{
    [DllImport("user32")] static extern bool UpdateLayeredWindow(IntPtr h, IntPtr dst, ref N.POINT p, ref N.SIZE s, IntPtr src, ref N.POINT o, uint key, ref BLEND b, uint f);
    [DllImport("gdi32")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
    [DllImport("gdi32")] static extern bool DeleteDC(IntPtr dc);
    [DllImport("gdi32")] static extern IntPtr SelectObject(IntPtr dc, IntPtr o);
    [DllImport("gdi32")] static extern bool DeleteObject(IntPtr o);
    [DllImport("user32")] static extern bool TrackMouseEvent(ref TRACK t);
    [StructLayout(LayoutKind.Sequential, Pack = 1)] struct BLEND { public byte op, flags, alpha, format; }
    [StructLayout(LayoutKind.Sequential)] struct TRACK { public int size; public uint flags; public IntPtr h; public uint time; }

    // Au repos, des teintes douces ; sous la souris, des couleurs vives dans une gélule de verre
    static readonly Color[] Teinte = { Color.FromArgb(0xfb, 0xbc, 0x2e), Color.FromArgb(0x2f, 0xca, 0x45), Color.FromArgb(0xff, 0x5c, 0x57) }, Vive = { Color.FromArgb(0xff, 0xcb, 0x05), Color.FromArgb(0x08, 0xcb, 0x46), Color.FromArgb(0xfb, 0x1b, 0x27) }, Signe = { Color.FromArgb(0x93, 0x66, 0), Color.FromArgb(0, 0x6e, 0x12), Color.FromArgb(0x86, 0x04, 0x0c) };
    static readonly Color Bleu = Color.FromArgb(0x96, 0xed, 0xfc), BleuSigne = Color.FromArgb(0x1c, 0x75, 0xac);
    static readonly string[] Nom = { "min", "max", "close" };
    static bool on, solo; static uint mine; static Pane pane; static IntPtr target; static bool visible, over; static int down = -1, hot = -1;
    static int x, y, w, h, dx, dy, tries; static double z = 1, grow; static readonly double[] size = new double[3]; static uint color = 0x202020; static bool canMin, canMax; static Timer anim, sample, chase; static Control host; static bool busy;

    class Pane : NativeWindow
    {
        public Pane() { CreateHandle(new CreateParams { Caption = "Nacre", Style = unchecked((int)0x80000000), ExStyle = 0x80000 | 0x80 | 0x8 | 0x08000000 }); }
        protected override void WndProc(ref Message m)
        {
            switch (m.Msg)
            {
                case 0x21: m.Result = (IntPtr)3; return; // jamais active
                case 0x200: if (!over) { var t = new TRACK { size = Marshal.SizeOf(typeof(TRACK)), flags = 2, h = Handle }; TrackMouseEvent(ref t); over = true; } Hot(At(m.LParam)); return;
                case 0x2A3: over = false; down = -1; Hot(-1); return;
                case 0x201: case 0x203: down = At(m.LParam); Wake(); if (down >= 0) Program.Emit("light", new D { ["k"] = Nom[down], ["hwnd"] = target.ToInt64() }); return;
                case 0x202: down = -1; Wake(); return;
            }
            base.WndProc(ref m);
        }
    }

    /// pid : Nacre elle-même, dont les fenêtres portent déjà leurs propres boutons.
    public static bool Set(bool v, bool round, int pid) { mine = (uint)pid; if (v || round) Start(); on = v; Corners.On = round; Post(() => { if (!on) Hide(); if (!Corners.On) Corners.Hide(); chase.Enabled = on || Corners.On; }); return true; }
    static void Start()
    {
        if (host != null) return; var ok = new System.Threading.ManualResetEvent(false);
        var t = new System.Threading.Thread(() =>
        {
            host = new Control(); host.CreateControl(); var _ = host.Handle;
            chase = new Timer { Interval = 30 }; chase.Tick += (s, e) => Chase(); ok.Set(); Application.Run();
        }) { IsBackground = true, Priority = System.Threading.ThreadPriority.AboveNormal }; t.SetApartmentState(System.Threading.ApartmentState.STA); t.Start(); ok.WaitOne(3000);
    }
    static void Post(Action a) { var q = host; if (q == null || !q.IsHandleCreated) return; try { q.BeginInvoke((Action)(() => { try { a(); } catch (Exception e) { Program.Emit("log", "pastilles : " + e.Message); } })); } catch (InvalidOperationException) { } }
    /// Tant que la fenêtre bouge, on la suit à chaque image de l'écran.
    static void Chase()
    {
        if (busy || !visible && !Corners.Visible) return; bool held = (N.GetAsyncKeyState(1) & 0x8000) != 0; if (chase.Interval != (held ? 10 : 30)) chase.Interval = held ? 10 : 30;
        if (!Step2()) return; busy = true;
        try { for (int t0 = Environment.TickCount, n = 0; (visible || Corners.Visible) && unchecked(Environment.TickCount - t0) < 120 && n < 4000; n++) { if (N.DwmFlush() != 0) System.Threading.Thread.Sleep(8); else System.Threading.Thread.Sleep(1); if (Step2()) t0 = Environment.TickCount; Application.DoEvents(); } }
        finally { busy = false; }
    }
    static bool Step2() { bool a = Step1(), b = Corners.Step(); return a || b; }
    static void Hide() { target = IntPtr.Zero; sample?.Stop(); if (!visible) return; visible = over = false; hot = down = -1; grow = 0; anim?.Stop(); N.ShowWindow(pane.Handle, 0); }

    static double Cx(int i) => solo ? w / 2.0 : w - (15 + 7 + (2 - i) * 23) * z;
    static int At(IntPtr l) { int v = unchecked((int)l.ToInt64()), px = (short)(v & 0xFFFF); if (solo) return 2; for (int i = 0; i < 3; i++) if (Math.Abs(px - Cx(i)) <= 11.5 * z) return i == 0 && !canMin || i == 1 && !canMax ? -1 : i; return -1; }
    static void Hot(int i) { if (i == hot && anim != null && anim.Enabled) return; hot = i; Wake(); }

    /// Appelée à chaque changement de fenêtre active, avec ce que le moteur vient de lire.
    public static void Show(IntPtr win, D f) { if (on || Corners.On) Post(() => { if (on) Place(win, f); if (Corners.On) Corners.Place(win, f); }); }
    static void Place(IntPtr win, D f)
    {
        N.GetWindowThreadProcessId(win, out var pid);
        if (f == null || pid == mine || !f.TryGetValue("caption", out var q) || !(bool)f["app"] && !f.ContainsKey("solo") || (bool)f["fullscreen"] || N.IsIconic(win)) { Hide(); return; }
        var c = (D)q; N.GetWindowRect(win, out var r); bool neuf = win != target || !visible;
        x = (int)c["x"]; y = (int)c["y"]; w = Math.Max(8, (int)c["w"]); h = Math.Max(8, (int)c["h"]); dx = x - r.R; dy = y - r.T; target = win;
        solo = f.ContainsKey("solo"); canMin = (bool)f["canMin"]; canMax = (bool)f["canMax"]; z = 1; try { z = Math.Max(1, N.GetDpiForWindow(win) / 96.0); } catch { }
        var k = (string)f["captionColor"]; color = Convert.ToUInt32(k.Substring(1), 16);
        if (pane == null) pane = new Pane();
        if (neuf && visible) N.ShowWindow(pane.Handle, 0); // repasse devant la nouvelle fenêtre
        Draw(); N.SetWindowPos(pane.Handle, (IntPtr)(-1), x, y, 0, 0, 0x0001 | 0x0010 | 0x0040); visible = true;
        // Une fenêtre qui vient de s'ouvrir n'a pas encore sa vraie couleur : on relit quelques fois
        if (sample == null) { sample = new Timer(); sample.Tick += (s, e) => { Tint(); sample.Interval = ++tries < 3 ? 120 : tries < 6 ? 400 : 2000; }; }
        if (neuf) { tries = 0; sample.Interval = 50; } if (!sample.Enabled) sample.Start();
    }
    static void Tint()
    {
        if (!visible) { sample.Stop(); return; }
        var dc = N.GetDC(IntPtr.Zero); uint p = N.GetPixel(dc, x - 6, y + h / 2); N.ReleaseDC(IntPtr.Zero, dc); if (p == 0xFFFFFFFF) return;
        uint v = (p & 255) << 16 | p & 0xFF00 | p >> 16 & 255; if (v != color) { color = v; Draw(); }
    }
    /// La fenêtre bouge : les pastilles la suivent tout de suite. Vrai si elles ont bougé.
    public static void Follow(IntPtr win) { if (visible && win == target || Corners.Visible) Post(Chase); }
    static bool Step1()
    {
        var win = target; if (!visible) return false; if (N.IsIconic(win) || !N.IsWindowVisible(win) || !N.GetWindowRect(win, out var r)) { Hide(); return false; }
        int nx = r.R + dx, ny = r.T + dy; if (nx == x && ny == y) return false; x = nx; y = ny; N.SetWindowPos(pane.Handle, IntPtr.Zero, x, y, 0, 0, 0x0001 | 0x0004 | 0x0010); return true;
    }
    public static void Gone(IntPtr win) { if (Corners.Visible && win == Corners.Target) Post(() => { if (win == Corners.Target) Corners.Hide(); }); if (visible && win == target) Post(() => { if (win == target) Hide(); }); }

    static void Wake() { if (!visible) return; if (anim == null) { anim = new Timer { Interval = 15 }; anim.Tick += (s, e) => Step(); } anim.Start(); }
    static void Step()
    {
        bool busy = false; double Go(double a, double b) { double n = a + (b - a) * .34; if (Math.Abs(b - n) < .01) return b; busy = true; return n; }
        grow = Go(grow, over ? 1 : 0); for (int i = 0; i < 3; i++) size[i] = Go(size[i], i == down ? -.6 : i == hot ? 1 : 0);
        Draw(); if (!busy) anim.Stop();
    }
    static void Draw()
    {
        if (pane == null) return;
        // Dessin trois fois plus grand, puis réduit : des ronds parfaitement lisses
        const int F = 3; using (var b = new Bitmap(w * F, h * F, PixelFormat.Format32bppRgb))
        {
            using (var g = Graphics.FromImage(b))
            {
                var fond = Color.FromArgb(255, (int)(color >> 16 & 255), (int)(color >> 8 & 255), (int)(color & 255)); bool clair = fond.GetBrightness() > .5;
                g.Clear(fond); g.SmoothingMode = SmoothingMode.AntiAlias; g.PixelOffsetMode = PixelOffsetMode.HighQuality; g.ScaleTransform(F, F);
                if (solo) Solo(g, clair); else Trois(g, clair);
            }
            var l = b.LockBits(new Rectangle(0, 0, w * F, h * F), ImageLockMode.ReadOnly, PixelFormat.Format32bppRgb); var src = new int[w * F * h * F]; try { Marshal.Copy(l.Scan0, src, 0, src.Length); } finally { b.UnlockBits(l); }
            var px = new int[w * h]; for (int v = 0; v < h; v++) for (int u = 0; u < w; u++)
            {
                int R = 0, G = 0, B = 0; for (int q = 0; q < F; q++) for (int p = 0, o = (v * F + q) * w * F + u * F; p < F; p++, o++) { int c = src[o]; R += c >> 16 & 255; G += c >> 8 & 255; B += c & 255; }
                px[v * w + u] = 255 << 24 | R / (F * F) << 16 | G / (F * F) << 8 | B / (F * F);
            }
            Push(pane.Handle, px, w, h, x, y);
        }
    }

    [StructLayout(LayoutKind.Sequential)] struct BMI { public int size, w, h; public short planes, bits; public int comp, img, xp, yp, used, imp; }
    [DllImport("gdi32")] static extern IntPtr CreateDIBSection(IntPtr dc, ref BMI b, uint u, out IntPtr bits, IntPtr s, uint o);
    /// Pose une image dans une fenêtre superposée, à partir de points déjà multipliés par leur opacité.
    internal static void Push(IntPtr win, int[] px, int cw, int ch, int x, int y)
    {
        IntPtr sc = N.GetDC(IntPtr.Zero), dc = CreateCompatibleDC(sc); var i = new BMI { size = 40, w = cw, h = -ch, planes = 1, bits = 32 }; var bm = CreateDIBSection(sc, ref i, 0, out var bits, IntPtr.Zero, 0); var old = SelectObject(dc, bm);
        try { Marshal.Copy(px, 0, bits, px.Length); var p = new N.POINT { X = x, Y = y }; var s = new N.SIZE { W = cw, H = ch }; var o = new N.POINT(); var bl = new BLEND { alpha = 255, format = 1 }; UpdateLayeredWindow(win, IntPtr.Zero, ref p, ref s, dc, ref o, 0, ref bl, 2); }
        finally { SelectObject(dc, old); DeleteObject(bm); DeleteDC(dc); N.ReleaseDC(IntPtr.Zero, sc); }
    }
    static Color Mix(Color a, Color b, double k) => Color.FromArgb((int)(a.R + (b.R - a.R) * k), (int)(a.G + (b.G - a.G) * k), (int)(a.B + (b.B - a.B) * k));
    static Color Al(Color c, double a) => Color.FromArgb((int)Math.Max(0, Math.Min(255, a * 255)), c);
    static GraphicsPath Gelule(float l, float t, float w, float h) { var p = new GraphicsPath(); p.AddArc(l, t, h, h, 90, 180); p.AddArc(l + w - h, t, h, h, 270, 180); p.CloseFigure(); return p; }
    /// Lueur douce sous un bouton, comme une lumière posée sur du verre.
    static void Halo(Graphics g, float cx, float cy, float r, Color c, double a)
    {
        if (a < .02) return; using (var p = new GraphicsPath()) { p.AddEllipse(cx - r, cy - r, 2 * r, 2 * r); using (var f = new PathGradientBrush(p) { CenterPoint = new PointF(cx, cy), CenterColor = Al(c, a), SurroundColors = new[] { Al(c, 0) } }) g.FillPath(f, p); }
    }
    static void Croix(Graphics g, Color c, float cx, float cy, float a, float e) { using (var p = new Pen(c, e) { StartCap = LineCap.Round, EndCap = LineCap.Round }) { g.DrawLine(p, cx - a, cy - a, cx + a, cy + a); g.DrawLine(p, cx - a, cy + a, cx + a, cy - a); } }
    static void Trois(Graphics g, bool clair)
    {
        float cy = h / 2f, u = (float)z;
        if (grow > .02)
        {
            float gh = Math.Min(h - 3, 25 * u), l = (float)Cx(0) - 15 * u, lw = (float)(Cx(2) - Cx(0)) + 30 * u; using (var p = Gelule(l, cy - gh / 2, lw, gh))
            {
                using (var f = new LinearGradientBrush(new RectangleF(l, cy - gh / 2 - 1, lw, gh + 2), Al(Color.White, grow * (clair ? .75 : .2)), Al(Color.White, grow * (clair ? .35 : .07)), 90f)) g.FillPath(f, p);
                g.SetClip(p); for (int i = 0; i < 3; i++) Halo(g, (float)Cx(i), cy + 5 * u, 14 * u, Vive[i], grow * .42); g.ResetClip();
                using (var f = new LinearGradientBrush(new RectangleF(l, cy - gh / 2 - 1, lw, gh + 2), Al(Color.White, grow * (clair ? 1 : .55)), Al(clair ? Color.Gray : Color.White, grow * (clair ? .28 : .16)), 90f)) using (var q = new Pen(f, u)) g.DrawPath(q, p);
            }
        }
        for (int i = 0; i < 3; i++)
        {
            bool off = i == 0 && !canMin || i == 1 && !canMax; float cx = (float)Cx(i), r = (float)((7 + grow * .4 + size[i] * 1.1) * z);
            using (var f = new SolidBrush(off ? Color.FromArgb(102, 128, 128, 128) : Mix(Teinte[i], Vive[i], grow))) g.FillEllipse(f, cx - r, cy - r, 2 * r, 2 * r); if (off || grow < .03) continue;
            var c = Al(Signe[i], grow * .92); float a = 2.7f * u, e = 1.9f * u;
            if (i == 2) Croix(g, c, cx, cy, a, e);
            else if (i == 0) using (var p = new Pen(c, e) { StartCap = LineCap.Round, EndCap = LineCap.Round }) g.DrawLine(p, cx - a * 1.2f, cy, cx + a * 1.2f, cy);
            else using (var f = new SolidBrush(c)) using (var p = new Pen(c, .8f * u) { LineJoin = LineJoin.Round })
                foreach (var t in new[] { new[] { new PointF(cx - 3 * u, cy - 3 * u), new PointF(cx + 1.6f * u, cy - 3 * u), new PointF(cx - 3 * u, cy + 1.6f * u) }, new[] { new PointF(cx + 3 * u, cy + 3 * u), new PointF(cx - 1.6f * u, cy + 3 * u), new PointF(cx + 3 * u, cy - 1.6f * u) } }) { g.FillPolygon(f, t); g.DrawPolygon(p, t); }
        }
    }
    /// Petite fenêtre qui ne peut que se fermer : une seule croix, bleue, posée dans un creux.
    static void Solo(Graphics g, bool clair)
    {
        float cx = (float)Cx(2), cy = h / 2f, u = (float)z, R = Math.Min(h / 2f - 1, 12.5f * u), r = (float)((7.6 + size[2] * 1.1) * z);
        using (var f = new LinearGradientBrush(new RectangleF(cx - R - 1, cy - R - 1, 2 * R + 2, 2 * R + 2), Al(Color.Black, clair ? .1 : .3), Al(Color.White, clair ? .75 : .1), 90f)) g.FillEllipse(f, cx - R, cy - R, 2 * R, 2 * R);
        Halo(g, cx, cy + 3.2f * u, r + 4.5f * u, Bleu, clair ? .85 : .5); using (var f = new SolidBrush(Bleu)) g.FillEllipse(f, cx - r, cy - r, 2 * r, 2 * r); Croix(g, BleuSigne, cx, cy, 2.5f * u, 2.1f * u);
    }
}

/// Coins arrondis de la fenêtre active. Quatre minuscules images, hors du contenu, prolongent ce qui se trouve derrière la
/// fenêtre : l'application n'est jamais modifiée, et il n'y a rien à remettre en place si Nacre s'arrête.
static class Corners
{
    [DllImport("user32")] static extern int GetWindowRgnBox(IntPtr h, out N.RECT r);
    [DllImport("user32")] static extern bool GetLayeredWindowAttributes(IntPtr h, out uint k, out byte a, out uint f);
    class Coin : NativeWindow { public Coin() { CreateHandle(new CreateParams { Caption = "Nacre", Style = unchecked((int)0x80000000), ExStyle = 0x80000 | 0x80 | 0x20 | 0x8 | 0x08000000 }); } public bool Up; }
    public static bool On; public static bool Visible; public static IntPtr Target;
    static Coin[] coins; static N.RECT at, ins, mon; static int n; static double ray; static Timer relit; static int fois, tour;

    public static void Hide() { Target = IntPtr.Zero; relit?.Stop(); if (!Visible) return; Visible = false; foreach (var c in coins) { c.Up = false; N.ShowWindow(c.Handle, 0); } }
    /// Vrai pour une vraie fenêtre rectangulaire, posée librement : ni agrandie, ni en plein écran, ni déjà découpée par son auteur.
    static bool Bonne(IntPtr h, D f)
    {
        if (f == null || (bool)f["desktop"] || (bool)f["fullscreen"] || !(bool)f["app"] && !f.ContainsKey("solo") || N.IsIconic(h) || N.IsZoomed(h) || GetWindowRgnBox(h, out _) != 0) return false;
        return (N.GetWindowLongPtr(h, -20).ToInt64() & 0x80000) == 0 || GetLayeredWindowAttributes(h, out _, out _, out _);
    }
    public static void Place(IntPtr h, D f)
    {
        if (!Bonne(h, f)) { Hide(); return; }
        var q = (D)f["rect"]; var fr = new N.RECT { L = (int)q["x"], T = (int)q["y"] }; fr.R = fr.L + (int)q["w"]; fr.B = fr.T + (int)q["h"]; if (fr.W < 160 || fr.H < 90 || !N.GetWindowRect(h, out var wr)) { Hide(); return; }
        double z = 1; try { z = Math.Max(1, N.GetDpiForWindow(h) / 96.0); } catch { } bool neuf = h != Target || !Visible; ray = 12 * z; n = (int)Math.Ceiling(ray) + 1;
        ins = new N.RECT { L = fr.L - wr.L, T = fr.T - wr.T, R = fr.R - wr.R, B = fr.B - wr.B }; var m = Screen.FromHandle(h).Bounds; mon = new N.RECT { L = m.Left, T = m.Top, R = m.Right, B = m.Bottom };
        if (coins == null) coins = new[] { new Coin(), new Coin(), new Coin(), new Coin() }; if (neuf) foreach (var k in coins) if (k.Up) { k.Up = false; N.ShowWindow(k.Handle, 0); } Target = h; at = fr; Visible = true;
        for (int i = 0; i < 4; i++) { Peindre(i); if (coins[i].Up) N.SetWindowPos(coins[i].Handle, (IntPtr)(-1), 0, 0, 0, 0, 0x0013); } // au-dessus des pastilles
        if (relit == null) { relit = new Timer(); relit.Tick += (s, e) => { if (Visible) for (int i = 0; i < 4; i++) Peindre(i); relit.Interval = ++fois < 4 ? 130 : 900; }; }
        if (neuf) { fois = 0; relit.Interval = 60; } if (!relit.Enabled) relit.Start();
    }
    static int X(int i) => (i & 1) == 0 ? at.L : at.R - n;
    static int Y(int i) => i < 2 ? at.T : at.B - n;
    /// Un coin collé au bord de l'écran reste droit : il n'y a rien derrière.
    static bool Libre(int i) => ((i & 1) == 0 ? at.L - 3 >= mon.L : at.R + 3 <= mon.R) && (i < 2 ? at.T - 3 >= mon.T : at.B + 3 <= mon.B);
    static void Peindre(int i)
    {
        var c = coins[i]; if (!Libre(i)) { if (c.Up) { c.Up = false; N.ShowWindow(c.Handle, 0); } return; }
        bool g0 = (i & 1) == 0, h0 = i < 2; int x = X(i), y = Y(i), S = n + 4, sx = g0 ? x - 2 : x - 2, sy = h0 ? y - 2 : y - 2;
        using (var vu = new Bitmap(S, S, PixelFormat.Format32bppRgb))
        {
            var o = new int[n * n]; using (var g = Graphics.FromImage(vu)) g.CopyFromScreen(sx, sy, 0, 0, new Size(S, S));
            // Une colonne et une ligne juste à l'extérieur de la fenêtre, et la couleur de sa bordure
            int cx = g0 ? 0 : S - 1, cy = h0 ? 0 : S - 1; var bord = vu.GetPixel(g0 ? 2 : S - 3, h0 ? S - 1 : 0);
            for (int b = 0; b < n; b++) for (int a = 0; a < n; a++)
            {
                double u = (g0 ? a : n - 1 - a) + .5, v = (h0 ? b : n - 1 - b) + .5, d = Math.Sqrt((ray - u) * (ray - u) + (ray - v) * (ray - v)) - ray; if (u > ray || v > ray) continue;
                double hors = Math.Max(0, Math.Min(1, d + .5)), trait = Math.Max(0, Math.Min(1, 1.5 - Math.Abs(d + .5))) * (1 - hors); if (hors + trait <= 0) continue;
                Color p = vu.GetPixel(cx, b + 2), q = vu.GetPixel(a + 2, cy); double k = v / (u + v), al = hors + trait * .9; // le plus proche des deux côtés l'emporte
                double R = (p.R * k + q.R * (1 - k)) * hors + bord.R * trait * .9, G = (p.G * k + q.G * (1 - k)) * hors + bord.G * trait * .9, B = (p.B * k + q.B * (1 - k)) * hors + bord.B * trait * .9;
                int A = (int)(Math.Min(1, al) * 255); o[b * n + a] = A << 24 | (int)Math.Min(A, R) << 16 | (int)Math.Min(A, G) << 8 | (int)Math.Min(A, B);
            }
            Lights.Push(c.Handle, o, n, n, x, y);
        }
        if (!c.Up) { c.Up = true; N.SetWindowPos(c.Handle, (IntPtr)(-1), x, y, 0, 0, 0x0001 | 0x0010 | 0x0040); }
    }
    /// La fenêtre bouge : les coins la suivent, et se repeignent chacun leur tour.
    public static bool Step()
    {
        if (!Visible) return false; if (N.IsIconic(Target) || !N.IsWindowVisible(Target) || N.IsZoomed(Target) || !N.GetWindowRect(Target, out var w)) { Hide(); return false; }
        var r = new N.RECT { L = w.L + ins.L, T = w.T + ins.T, R = w.R + ins.R, B = w.B + ins.B }; if (r.L == at.L && r.T == at.T && r.R == at.R && r.B == at.B) return false; at = r;
        for (int i = 0; i < 4; i++) { var c = coins[i]; if (!Libre(i)) { if (c.Up) { c.Up = false; N.ShowWindow(c.Handle, 0); } } else if (c.Up) N.SetWindowPos(c.Handle, IntPtr.Zero, X(i), Y(i), 0, 0, 0x0001 | 0x0004 | 0x0010); }
        if (++tour % 4 == 0) Peindre(tour / 4 % 4); return true;
    }
}
