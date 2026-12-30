using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using D = System.Collections.Generic.Dictionary<string, object>;

/// Icônes de la zone de notification de Windows 10, y compris celles cachées derrière la flèche.
/// Windows ne propose pas de fonction pour les lire : on interroge la barre d'outils de l'Explorateur.
static class Tray
{
    [DllImport("kernel32")] static extern IntPtr VirtualAllocEx(IntPtr p, IntPtr a, IntPtr n, uint t, uint f);
    [DllImport("kernel32")] static extern bool VirtualFreeEx(IntPtr p, IntPtr a, IntPtr n, uint t);
    [DllImport("kernel32")] static extern bool ReadProcessMemory(IntPtr p, IntPtr a, byte[] b, IntPtr n, out IntPtr r);
    [DllImport("user32")] static extern bool AllowSetForegroundWindow(int pid);
    class Item { public IntPtr Bar, Hwnd, Icon; public uint Uid, Msg; public int Index; public string Tip; public N.RECT Rc; public bool Over; }

    static void Find(IntPtr p, List<IntPtr> o)
    {
        var h = IntPtr.Zero; while ((h = N.FindWindowEx(p, h, null, null)) != IntPtr.Zero) { if (N.Class(h) == "ToolbarWindow32") o.Add(h); else Find(h, o); }
    }
    static List<Item> Read()
    {
        var l = new List<Item>(); var bars = new List<IntPtr>(); var tray = N.FindWindow("Shell_TrayWnd", null); if (tray == IntPtr.Zero) return l;
        var area = N.FindWindowEx(tray, IntPtr.Zero, "TrayNotifyWnd", null); if (area != IntPtr.Zero) Find(area, bars);
        var over = N.FindWindow("NotifyIconOverflowWindow", null); int first = bars.Count; if (over != IntPtr.Zero) Find(over, bars);
        for (int b = 0; b < bars.Count; b++)
        {
            var bar = bars[b]; N.GetWindowThreadProcessId(bar, out var pid); var p = N.OpenProcess(0x1000 | 0x8 | 0x10 | 0x20, false, pid); if (p == IntPtr.Zero) continue;
            var mem = VirtualAllocEx(p, IntPtr.Zero, (IntPtr)4096, 0x3000, 4);
            try
            {
                if (mem == IntPtr.Zero) continue; if (N.SendMessageTimeout(bar, 0x418, IntPtr.Zero, IntPtr.Zero, 2, 500, out var cnt) == IntPtr.Zero) continue;
                for (int i = 0; i < Math.Min(80, (int)cnt); i++)
                {
                    if (N.SendMessageTimeout(bar, 0x417, (IntPtr)i, mem, 2, 500, out var ok) == IntPtr.Zero || ok == IntPtr.Zero) continue;
                    var t = new byte[32]; if (!ReadProcessMemory(p, mem, t, (IntPtr)32, out _) || (t[8] & 8) != 0) continue; // bouton masqué
                    var data = (IntPtr)BitConverter.ToInt64(t, 16); var d = new byte[32]; if (data == IntPtr.Zero || !ReadProcessMemory(p, data, d, (IntPtr)32, out _)) continue;
                    var it = new Item { Bar = bar, Index = i, Hwnd = (IntPtr)BitConverter.ToInt64(d, 0), Uid = BitConverter.ToUInt32(d, 8), Msg = BitConverter.ToUInt32(d, 12), Icon = (IntPtr)BitConverter.ToInt64(d, 24), Tip = "", Over = b >= first };
                    if (!N.IsWindow(it.Hwnd)) continue; // programme fermé sans retirer son icône
                    var s = (IntPtr)BitConverter.ToInt64(t, 24); var tx = new byte[256]; if ((long)s > 0xFFFF && ReadProcessMemory(p, s, tx, (IntPtr)256, out _)) { it.Tip = Encoding.Unicode.GetString(tx); int z = it.Tip.IndexOf('\0'); if (z >= 0) it.Tip = it.Tip.Substring(0, z); }
                    if (N.SendMessageTimeout(bar, 0x41D, (IntPtr)i, mem, 2, 500, out ok) != IntPtr.Zero && ok != IntPtr.Zero) { var r = new byte[16]; if (ReadProcessMemory(p, mem, r, (IntPtr)16, out _)) it.Rc = new N.RECT { L = BitConverter.ToInt32(r, 0), T = BitConverter.ToInt32(r, 4), R = BitConverter.ToInt32(r, 8), B = BitConverter.ToInt32(r, 12) }; }
                    l.Add(it);
                }
            }
            finally { if (mem != IntPtr.Zero) VirtualFreeEx(p, mem, IntPtr.Zero, 0x8000); N.CloseHandle(p); }
        }
        return l;
    }
    static string Png(IntPtr h)
    {
        if (h == IntPtr.Zero) return null;
        try { using (var i = Icon.FromHandle(h)) using (var b = i.ToBitmap()) using (var m = new MemoryStream()) { b.Save(m, System.Drawing.Imaging.ImageFormat.Png); return "data:image/png;base64," + Convert.ToBase64String(m.ToArray()); } } catch { return null; }
    }
    /// Secours quand l'icône affichée ne peut pas être copiée : celle du programme.
    static string FileIcon(string exe) { try { using (var i = Icon.ExtractAssociatedIcon(exe)) return Png(i.Handle); } catch { return null; } }
    public static object List()
    {
        var o = new List<D>(); foreach (var i in Read()) { N.GetWindowThreadProcessId(i.Hwnd, out var pid); o.Add(new D { ["hwnd"] = i.Hwnd.ToInt64(), ["uid"] = (long)i.Uid, ["pid"] = (long)pid, ["exe"] = Wins.Exe(pid), ["cls"] = N.Class(i.Hwnd), ["tip"] = i.Tip, ["hidden"] = i.Over, ["img"] = Png(i.Icon) ?? FileIcon(Wins.Exe(pid)) }); } return o;
    }
    /// how : left, right ou double. Le clic passe par la barre d'outils de Windows, qui le transmet au programme sous la forme qu'il attend.
    /// direct : envoi au programme lui-même, si la première méthode ne donne rien.
    public static object Click(long hwnd, long uid, string how, bool direct)
    {
        Item it = null; foreach (var x in Read()) if (x.Hwnd.ToInt64() == hwnd && x.Uid == uid) { it = x; break; } if (it == null) return false;
        Input.Nudge(); AllowSetForegroundWindow(-1); // le menu du programme doit pouvoir passer devant
        var msgs = how == "right" ? new uint[] { 0x204, 0x205 } : how == "double" ? new uint[] { 0x201, 0x202, 0x203, 0x202 } : new uint[] { 0x201, 0x202 };
        if (direct || it.Rc.W <= 0) { foreach (var m in msgs) N.PostMessage(it.Hwnd, it.Msg, (IntPtr)it.Uid, (IntPtr)m); if (how == "right") N.PostMessage(it.Hwnd, it.Msg, (IntPtr)it.Uid, (IntPtr)0x7B); return true; }
        var at = (IntPtr)((it.Rc.T + it.Rc.H / 2) << 16 | (it.Rc.L + it.Rc.W / 2)); N.PostMessage(it.Bar, 0x200, IntPtr.Zero, at);
        foreach (var m in msgs) N.PostMessage(it.Bar, m, (IntPtr)(m == 0x201 || m == 0x203 ? 1 : m == 0x204 ? 2 : 0), at); return true;
    }
}

/// Commandes du menu de la barre des tâches et du menu Win + X.
static class Shell
{
    [ComImport, Guid("37c994e7-432b-4834-a2f7-dce1f13b834b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ITip { void Toggle(IntPtr h); }
    [DllImport("user32")] static extern IntPtr GetDesktopWindow();
    static dynamic App() => Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));
    public static object Do(string what)
    {
        switch (what)
        {
            case "cascade": App().CascadeWindows(); return true;
            case "stack": App().TileHorizontally(); return true;
            case "side": App().TileVertically(); return true;
            case "run": Input.Nudge(); App().FileRun(); return true;
            case "keyboard": return Keyboard();
        }
        return false;
    }
    static bool Keyboard()
    {
        for (int i = 0; i < 2; i++)
        {
            try { var o = Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("4ce576fa-83dc-4F88-951c-9d0782b4e376"))); try { ((ITip)o).Toggle(GetDesktopWindow()); return true; } finally { Marshal.ReleaseComObject(o); } }
            catch (Exception) when (i == 0)
            {
                var f = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonProgramFiles), @"microsoft shared\ink\TabTip.exe"); if (!File.Exists(f)) break;
                try { Process.Start(new ProcessStartInfo(f) { UseShellExecute = true }); } catch { break; } System.Threading.Thread.Sleep(700);
            }
            catch { break; }
        }
        Process.Start(new ProcessStartInfo("osk.exe") { UseShellExecute = true }); return true;
    }
    public static object Open(string file, string args, bool admin, string dir)
    {
        Input.Nudge(); try { Process.Start(new ProcessStartInfo(file, args ?? "") { UseShellExecute = true, Verb = admin ? "runas" : "", WorkingDirectory = dir ?? "" }); return true; }
        catch (System.ComponentModel.Win32Exception e) when (e.NativeErrorCode == 1223) { return true; } // refusé par l'utilisateur
    }
}
