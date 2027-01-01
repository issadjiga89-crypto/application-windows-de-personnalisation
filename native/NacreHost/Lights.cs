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

    static readonly Color[] Teinte = { Color.FromArgb(0xf8, 0xbc, 0x3a), Color.FromArgb(0x43, 0xc7, 0x55), Color.FromArgb(0xf8, 0x60, 0x5a) };
    static readonly string[] Nom = { "min", "max", "close" };
    static bool on; static uint mine; static Pane pane; static IntPtr target; static bool visible, over; static int down = -1, hot = -1;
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
    public static bool Set(bool v, int pid) { mine = (uint)pid; if (v) Start(); on = v; if (!v) Post(Hide); return true; }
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
        if (busy || !visible) return; bool held = (N.GetAsyncKeyState(1) & 0x8000) != 0; if (chase.Interval != (held ? 10 : 30)) chase.Interval = held ? 10 : 30;
        if (!Step1()) return; busy = true;
        try { for (int t0 = Environment.TickCount, n = 0; visible && unchecked(Environment.TickCount - t0) < 120 && n < 4000; n++) { if (N.DwmFlush() != 0) System.Threading.Thread.Sleep(8); else System.Threading.Thread.Sleep(1); if (Step1()) t0 = Environment.TickCount; Application.DoEvents(); } }
        finally { busy = false; }
    }
    static void Hide() { target = IntPtr.Zero; sample?.Stop(); chase?.Stop(); if (!visible) return; visible = over = false; hot = down = -1; grow = 0; anim?.Stop(); N.ShowWindow(pane.Handle, 0); }

    static double Cx(int i) => w - (15 + 7 + (2 - i) * 23) * z;
    static int At(IntPtr l) { int v = unchecked((int)l.ToInt64()), px = (short)(v & 0xFFFF); for (int i = 0; i < 3; i++) if (Math.Abs(px - Cx(i)) <= 11.5 * z) return i == 0 && !canMin || i == 1 && !canMax ? -1 : i; return -1; }
    static void Hot(int i) { if (i == hot && anim != null && anim.Enabled) return; hot = i; Wake(); }

    /// Appelée à chaque changement de fenêtre active, avec ce que le moteur vient de lire.
    public static void Show(IntPtr win, D f) { if (on) Post(() => { if (on) Place(win, f); }); }
    static void Place(IntPtr win, D f)
    {
        N.GetWindowThreadProcessId(win, out var pid);
        if (f == null || pid == mine || !f.TryGetValue("caption", out var q) || !(bool)f["app"] || (bool)f["fullscreen"] || N.IsIconic(win)) { Hide(); return; }
        var c = (D)q; N.GetWindowRect(win, out var r); bool neuf = win != target || !visible;
        x = (int)c["x"]; y = (int)c["y"]; w = Math.Max(8, (int)c["w"]); h = Math.Max(8, (int)c["h"]); dx = x - r.R; dy = y - r.T; target = win;
        canMin = (bool)f["canMin"]; canMax = (bool)f["canMax"]; z = 1; try { z = Math.Max(1, N.GetDpiForWindow(win) / 96.0); } catch { }
        var k = (string)f["captionColor"]; color = Convert.ToUInt32(k.Substring(1), 16);
        if (pane == null) pane = new Pane(); chase.Start();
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
    public static void Follow(IntPtr win) { if (visible && win == target) Post(Chase); }
    static bool Step1()
    {
        var win = target; if (!visible) return false; if (N.IsIconic(win) || !N.IsWindowVisible(win) || !N.GetWindowRect(win, out var r)) { Hide(); return false; }
        int nx = r.R + dx, ny = r.T + dy; if (nx == x && ny == y) return false; x = nx; y = ny; N.SetWindowPos(pane.Handle, IntPtr.Zero, x, y, 0, 0, 0x0001 | 0x0004 | 0x0010); return true;
    }
    public static void Gone(IntPtr win) { if (visible && win == target) Post(() => { if (win == target) Hide(); }); }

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
        using (var b = new Bitmap(w, h, PixelFormat.Format32bppPArgb))
        {
            using (var g = Graphics.FromImage(b))
            {
                g.Clear(Color.FromArgb(255, (int)(color >> 16 & 255), (int)(color >> 8 & 255), (int)(color & 255))); g.SmoothingMode = SmoothingMode.AntiAlias; g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                for (int i = 0; i < 3; i++)
                {
                    bool off = i == 0 && !canMin || i == 1 && !canMax; float cx = (float)Cx(i), cy = h / 2f, r = (float)((7 + size[i] * 1.3) * z);
                    using (var f = new SolidBrush(off ? Color.FromArgb(102, 128, 128, 128) : Teinte[i])) g.FillEllipse(f, cx - r, cy - r, 2 * r, 2 * r); if (off) continue;
                    using (var p = new Pen(Color.FromArgb(50, 0, 0, 0), (float)(.6 * z))) g.DrawEllipse(p, cx - r + .3f, cy - r + .3f, 2 * r - .6f, 2 * r - .6f);
                    if (grow < .03) continue; float a = (float)(3.1 * z);
                    using (var p = new Pen(Color.FromArgb((int)(grow * 165), 0, 0, 0), (float)(1.5 * z)) { StartCap = LineCap.Round, EndCap = LineCap.Round })
                    {
                        if (i == 2) { a *= .84f; g.DrawLine(p, cx - a, cy - a, cx + a, cy + a); g.DrawLine(p, cx - a, cy + a, cx + a, cy - a); continue; }
                        g.DrawLine(p, cx - a, cy, cx + a, cy); if (i == 1) g.DrawLine(p, cx, cy - a, cx, cy + a);
                    }
                }
            }
            IntPtr sc = N.GetDC(IntPtr.Zero), dc = CreateCompatibleDC(sc), bm = b.GetHbitmap(Color.FromArgb(0)), old = SelectObject(dc, bm);
            try { var p = new N.POINT { X = x, Y = y }; var s = new N.SIZE { W = w, H = h }; var o = new N.POINT(); var bl = new BLEND { alpha = 255, format = 1 }; UpdateLayeredWindow(pane.Handle, IntPtr.Zero, ref p, ref s, dc, ref o, 0, ref bl, 2); }
            finally { SelectObject(dc, old); DeleteObject(bm); DeleteDC(dc); N.ReleaseDC(IntPtr.Zero, sc); }
        }
    }
}
