using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using D = System.Collections.Generic.Dictionary<string, object>;

/// Aperçus vivants des fenêtres, fournis par Windows lui-même (comme ceux de sa barre des tâches) : aucune image n'est
/// enregistrée, et l'application n'est pas dérangée. Chaque aperçu est une petite fenêtre posée sur la carte dessinée par Nacre.
static class Thumbs
{
    [StructLayout(LayoutKind.Sequential)] struct PROPS { public int flags; public N.RECT dest, src; public byte opacity; [MarshalAs(UnmanagedType.Bool)] public bool visible; [MarshalAs(UnmanagedType.Bool)] public bool client; }
    [DllImport("dwmapi")] static extern int DwmRegisterThumbnail(IntPtr dest, IntPtr src, out IntPtr id);
    [DllImport("dwmapi")] static extern int DwmUnregisterThumbnail(IntPtr id);
    [DllImport("dwmapi")] static extern int DwmUpdateThumbnailProperties(IntPtr id, ref PROPS p);
    [DllImport("dwmapi")] static extern int DwmQueryThumbnailSourceSize(IntPtr id, out N.SIZE s);

    class Pane : NativeWindow
    {
        public IntPtr Src, Id; public N.RECT In;
        public Pane() { CreateHandle(new CreateParams { Caption = "Nacre", Style = unchecked((int)0x80000000), ExStyle = 0x80 | 0x8 | 0x08000000 }); }
        protected override void WndProc(ref Message m)
        {
            if (m.Msg == 0x21) { m.Result = (IntPtr)3; return; }                                        // jamais active
            if (m.Msg == 0x201 || m.Msg == 0x207) { Program.Emit("thumb", new D { ["hwnd"] = Src.ToInt64(), ["op"] = m.Msg == 0x207 ? "close" : "open" }); return; }
            base.WndProc(ref m);
        }
    }
    static readonly List<Pane> live = new List<Pane>(); static readonly Stack<Pane> idle = new Stack<Pane>(); static Timer fade; static int alpha;

    static void Set(Pane p) { var q = new PROPS { flags = 1 | 4 | 8 | 16, dest = p.In, opacity = (byte)alpha, visible = true, client = false }; DwmUpdateThumbnailProperties(p.Id, ref q); }
    public static bool Hide()
    {
        fade?.Stop(); foreach (var p in live) { if (p.Id != IntPtr.Zero) DwmUnregisterThumbnail(p.Id); p.Id = IntPtr.Zero; N.ShowWindow(p.Handle, 0); idle.Push(p); }
        live.Clear(); return true;
    }
    /// Renvoie, pour chaque fenêtre demandée, si son aperçu vivant est bien en place.
    public static object Show(System.Collections.IEnumerable list)
    {
        Hide(); var o = new List<bool>(); alpha = 0;
        foreach (var x in list)
        {
            var a = (D)x; var src = Program.H(a); int w = Program.I(a, "w"), h = Program.I(a, "h"); IntPtr id = IntPtr.Zero; Pane p = null;
            if (N.IsWindow(src) && w > 8 && h > 8) { p = idle.Count > 0 ? idle.Pop() : new Pane(); if (DwmRegisterThumbnail(p.Handle, src, out id) != 0) id = IntPtr.Zero; }
            // Une fenêtre réduite dont Windows n'a gardé que la barre de titre n'a pas d'aperçu utile
            if (id != IntPtr.Zero && (DwmQueryThumbnailSourceSize(id, out var s) != 0 || s.W < 40 || s.H < 60)) { DwmUnregisterThumbnail(id); id = IntPtr.Zero; }
            else if (id != IntPtr.Zero)
            {
                DwmQueryThumbnailSourceSize(id, out s); double k = Math.Min(w / (double)s.W, h / (double)s.H); int tw = Math.Max(1, (int)(s.W * k)), th = Math.Max(1, (int)(s.H * k));
                p.Src = src; p.Id = id; p.In = new N.RECT { L = 0, T = 0, R = tw, B = th };
                // La petite fenêtre a exactement la taille de l'image : rien d'autre n'est recouvert
                N.SetWindowPos(p.Handle, new IntPtr(-1), Program.I(a, "x") + (w - tw) / 2, Program.I(a, "y") + (h - th) / 2, tw, th, 0x0010 | 0x0040); Set(p); live.Add(p);
            }
            if (id == IntPtr.Zero && p != null) idle.Push(p); o.Add(id != IntPtr.Zero);
        }
        if (live.Count > 0) { if (fade == null) { fade = new Timer { Interval = 15 }; fade.Tick += (s, e) => { alpha = Math.Min(255, alpha + 34); foreach (var p in live) Set(p); if (alpha == 255) fade.Stop(); }; } fade.Start(); }
        return o;
    }
}
