using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

static class Input
{
    static readonly Dictionary<string, ushort> Vk = new Dictionary<string, ushort>(StringComparer.OrdinalIgnoreCase)
    {
        ["Ctrl"] = 0x11, ["Control"] = 0x11, ["CommandOrControl"] = 0x11, ["Alt"] = 0x12, ["Shift"] = 0x10, ["Win"] = 0x5B, ["Super"] = 0x5B,
        ["Enter"] = 0x0D, ["Return"] = 0x0D, ["Esc"] = 0x1B, ["Escape"] = 0x1B, ["Tab"] = 9, ["Space"] = 0x20, ["Backspace"] = 8, ["Delete"] = 0x2E, ["Insert"] = 0x2D,
        ["Home"] = 0x24, ["End"] = 0x23, ["PageUp"] = 0x21, ["PageDown"] = 0x22, ["Left"] = 0x25, ["Up"] = 0x26, ["Right"] = 0x27, ["Down"] = 0x28,
        ["PrintScreen"] = 0x2C, ["Plus"] = 0xBB, ["Minus"] = 0xBD, ["Comma"] = 0xBC, ["Period"] = 0xBE,
        ["MediaPlayPause"] = 0xB3, ["MediaNextTrack"] = 0xB0, ["MediaPreviousTrack"] = 0xB1, ["VolumeUp"] = 0xAF, ["VolumeDown"] = 0xAE, ["VolumeMute"] = 0xAD
    };
    static readonly HashSet<ushort> Extended = new HashSet<ushort> { 0x2E, 0x2D, 0x24, 0x23, 0x21, 0x22, 0x25, 0x26, 0x27, 0x28, 0x5B, 0x2C, 0xB3, 0xB0, 0xB1, 0xAF, 0xAE, 0xAD };
    static readonly IntPtr Mark = new IntPtr(0x4E414352);

    static N.INPUT K(ushort vk, bool up) => new N.INPUT { type = 1, ki = new N.KEYBDINPUT { wVk = vk, dwFlags = (up ? 2u : 0) | (Extended.Contains(vk) ? 1u : 0), dwExtraInfo = Mark } };

    public static bool Keys(string combo)
    {
        if (string.IsNullOrWhiteSpace(combo)) return false;
        var l = new List<N.INPUT>(); var codes = new List<ushort>();
        foreach (var raw in combo.Split('+'))
        {
            var k = raw.Trim(); if (k.Length == 0) continue;
            if (Vk.TryGetValue(k, out var v)) codes.Add(v);
            else if (k.Length == 1 && char.IsLetterOrDigit(k[0])) codes.Add(char.ToUpperInvariant(k[0]));
            else if ((k[0] == 'F' || k[0] == 'f') && int.TryParse(k.Substring(1), out var f) && f >= 1 && f <= 24) codes.Add((ushort)(0x6F + f));
            else return false;
        }
        // Relâche les modificateurs encore enfoncés par l'utilisateur pour ne pas fausser la combinaison
        foreach (ushort m in new ushort[] { 0x10, 0x11, 0x12, 0x5B, 0x5C }) if (!codes.Contains(m) && (N.GetAsyncKeyState(m) & 0x8000) != 0) l.Add(K(m, true));
        foreach (var c in codes) l.Add(K(c, false));
        for (int i = codes.Count - 1; i >= 0; i--) l.Add(K(codes[i], true));
        return N.SendInput((uint)l.Count, l.ToArray(), Marshal.SizeOf(typeof(N.INPUT))) == l.Count;
    }

    public static void Nudge() => N.SendInput(2, new[] { K(0xE8, false), K(0xE8, true) }, Marshal.SizeOf(typeof(N.INPUT)));

    public static bool Type(string text)
    {
        var l = new List<N.INPUT>();
        foreach (ushort m in new ushort[] { 0x10, 0x11, 0x12, 0x5B, 0x5C }) if ((N.GetAsyncKeyState(m) & 0x8000) != 0) l.Add(K(m, true));
        foreach (var c in (text ?? "").Replace("\r\n", "\n"))
        {
            if (c == '\n') { l.Add(K(0x0D, false)); l.Add(K(0x0D, true)); continue; }
            l.Add(new N.INPUT { type = 1, ki = new N.KEYBDINPUT { wScan = c, dwFlags = 4, dwExtraInfo = Mark } });
            l.Add(new N.INPUT { type = 1, ki = new N.KEYBDINPUT { wScan = c, dwFlags = 6, dwExtraInfo = Mark } });
        }
        return N.SendInput((uint)l.Count, l.ToArray(), Marshal.SizeOf(typeof(N.INPUT))) == l.Count;
    }

    // Appui bref et isolé sur la touche Windows, et Win + X. Installé uniquement si l'une des options est activée ;
    // aucune touche n'est enregistrée ni transmise.
    // Le crochet a son propre fil : une frappe n'attend jamais le reste du moteur, même quand le PC est très chargé.
    static IntPtr hook; static N.HookProc proc; static bool alone, ateX; static volatile bool wantTap, wantX; static System.Windows.Forms.Control keys;
    static void Neutral() => N.SendInput(2, new[] { K(0xE8, false), K(0xE8, true) }, Marshal.SizeOf(typeof(N.INPUT)));
    public static bool WinKeys(bool tap, bool x)
    {
        wantTap = tap; wantX = x;
        if (keys == null)
        {
            if (!tap && !x) return true;
            using (var ready = new System.Threading.ManualResetEventSlim())
            {
                new System.Threading.Thread(() => { proc = OnKey; var k = new System.Windows.Forms.Control(); k.CreateControl(); var _ = k.Handle; keys = k;
                    // Windows débranche en silence un crochet jugé trop lent : on le rebranche chaque minute, hors de toute frappe
                    var neuf = new System.Windows.Forms.Timer { Interval = 60000 }; neuf.Tick += (q, e) => { if (hook == IntPtr.Zero || ateX || alone || Held() || (N.GetAsyncKeyState(0x5B) | N.GetAsyncKeyState(0x5C)) < 0) return; var old = hook; var h = N.SetWindowsHookEx(13, proc, N.GetModuleHandle(null), 0); if (h == IntPtr.Zero) return; hook = h; N.UnhookWindowsHookEx(old); }; neuf.Start(); ready.Set(); System.Windows.Forms.Application.Run(); }) { IsBackground = true, Priority = System.Threading.ThreadPriority.Highest }.Start();
                ready.Wait(3000);
            }
        }
        bool ok = false; keys.Invoke((Action)(() =>
        {
            if (!wantTap && !wantX) { if (hook != IntPtr.Zero) N.UnhookWindowsHookEx(hook); hook = IntPtr.Zero; alone = ateX = false; ok = true; }
            else { if (hook == IntPtr.Zero) hook = N.SetWindowsHookEx(13, proc, N.GetModuleHandle(null), 0); ok = hook != IntPtr.Zero; }
        }));
        return ok;
    }
    static IntPtr OnKey(int code, IntPtr w, IntPtr lp)
    {
        if (code >= 0)
        {
            var k = (N.KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lp, typeof(N.KBDLLHOOKSTRUCT));
            if (k.extra != Mark)
            {
                bool win = k.vkCode == 0x5B || k.vkCode == 0x5C, up = ((int)w & 1) == 1;
                if (k.vkCode == 0x58 && wantX)
                {
                    // La touche X est retenue pour que le menu de Windows ne s'ouvre pas en plus
                    if (up) { if (ateX) { ateX = false; return (IntPtr)1; } }
                    else if (ateX) return (IntPtr)1;
                    else if ((N.GetAsyncKeyState(0x5B) | N.GetAsyncKeyState(0x5C)) < 0 && !Held()) { alone = false; ateX = true; Neutral(); Program.Later("winX", null); return (IntPtr)1; }
                }
                // Capture d'écran demandée : le dock et la barre doivent y figurer
                if (!up && (k.vkCode == 0x2C || (k.vkCode == 0x53 && (N.GetAsyncKeyState(0x5B) | N.GetAsyncKeyState(0x5C)) < 0 && (N.GetAsyncKeyState(0x10) & 0x8000) != 0))) Program.Later("snapshot", null);
                if (win && !up) alone = alone || !Held();
                else if (!win) alone = false;
                else if (alone)
                {
                    alone = false;
                    // Une touche neutre empêche l'ouverture du menu Démarrer
                    if (wantTap) { Neutral(); Program.Later("winTap", null); }
                }
            }
        }
        return N.CallNextHookEx(hook, code, w, lp);
    }
    static bool Held() { foreach (var m in new[] { 0x10, 0x11, 0x12 }) if ((N.GetAsyncKeyState(m) & 0x8000) != 0) return true; return false; }
}
