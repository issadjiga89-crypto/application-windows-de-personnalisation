using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Management;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32;
using D = System.Collections.Generic.Dictionary<string, object>;

static class Sys
{
    // ── Audio ──
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMEnum { }
    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator { [PreserveSig] int EnumAudioEndpoints(int flow, int mask, out IMMDeviceCollection c); [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice d); }
    [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceCollection { [PreserveSig] int GetCount(out int n); [PreserveSig] int Item(int i, out IMMDevice d); }
    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice { [PreserveSig] int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); [PreserveSig] int OpenPropertyStore(int a, out N.IPropertyStore ps); [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id); }
    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioEndpointVolume
    {
        [PreserveSig] int R1(IntPtr p); [PreserveSig] int R2(IntPtr p); [PreserveSig] int GetChannelCount(out int n);
        [PreserveSig] int SetMasterVolumeLevel(float f, IntPtr g); [PreserveSig] int SetMasterVolumeLevelScalar(float f, IntPtr g);
        [PreserveSig] int GetMasterVolumeLevel(out float f); [PreserveSig] int GetMasterVolumeLevelScalar(out float f);
        [PreserveSig] int C1(int c, float f, IntPtr g); [PreserveSig] int C2(int c, float f, IntPtr g); [PreserveSig] int C3(int c, out float f); [PreserveSig] int C4(int c, out float f);
        [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, IntPtr g); [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m);
    }
    [ComImport, Guid("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9")] class PolicyClient { }
    [ComImport, Guid("F8679F50-850A-41CF-9C72-430F290290C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPolicyConfig
    {
        int a1(); int a2(); int a3(); int a4(); int a5(); int a6(); int a7(); int a8(); int a9(); int a10();
        [PreserveSig] int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, int role);
    }
    static T WithVol<T>(Func<IAudioEndpointVolume, T> f, T def)
    {
        var e = (IMMDeviceEnumerator)new MMEnum();
        try
        {
            if (e.GetDefaultAudioEndpoint(0, 1, out var d) != 0 || d == null) return def;
            var iid = typeof(IAudioEndpointVolume).GUID;
            if (d.Activate(ref iid, 23, IntPtr.Zero, out var o) != 0) return def;
            try { return f((IAudioEndpointVolume)o); } finally { Marshal.ReleaseComObject(o); Marshal.ReleaseComObject(d); }
        }
        finally { Marshal.ReleaseComObject(e); }
    }
    static D Vol() => WithVol(v => { v.GetMasterVolumeLevelScalar(out var f); v.GetMute(out var m); return new D { ["v"] = (int)Math.Round(f * 100), ["mute"] = m }; }, null);
    public static object SetVolume(int p) => WithVol(v => { p = Math.Max(0, Math.Min(100, p)); v.SetMasterVolumeLevelScalar(p / 100f, IntPtr.Zero); if (p > 0) v.SetMute(false, IntPtr.Zero); return true; }, false);
    public static object SetMute(bool m) => WithVol(v => { v.SetMute(m, IntPtr.Zero); return true; }, false);
    // ── Niveau du son qui sort du PC : un seul chiffre, aucun enregistrement ──
    [ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IAudioMeter { [PreserveSig] int GetPeakValue(out float v); }
    static volatile bool listen; static System.Threading.Thread ear;
    public static bool Peak(bool on)
    {
        listen = on; if (!on || (ear != null && ear.IsAlive)) return true;
        ear = new System.Threading.Thread(() =>
        {
            var l = new List<double>(); bool quiet = false;
            while (listen)
            {
                IMMDeviceEnumerator e = null; IMMDevice d = null; object o = null;
                try
                {
                    e = (IMMDeviceEnumerator)new MMEnum(); var iid = typeof(IAudioMeter).GUID; var until = DateTime.UtcNow.AddSeconds(20); // la sortie a pu changer : on la redemande de temps en temps
                    if (e.GetDefaultAudioEndpoint(0, 1, out d) == 0 && d != null && d.Activate(ref iid, 23, IntPtr.Zero, out o) == 0)
                        while (listen && DateTime.UtcNow < until)
                        {
                            if (((IAudioMeter)o).GetPeakValue(out var v) != 0) break; l.Add(Math.Round(v, 3));
                            if (l.Count >= 3) { bool q = l.TrueForAll(x => x < .004); if (!q || !quiet) Program.Emit("peak", l.ToArray()); quiet = q; l.Clear(); }
                            System.Threading.Thread.Sleep(quiet ? 90 : 32);
                        }
                    else System.Threading.Thread.Sleep(3000);
                }
                catch { System.Threading.Thread.Sleep(3000); }
                finally { foreach (var c in new[] { o, d, (object)e }) if (c != null) try { Marshal.ReleaseComObject(c); } catch { } }
            }
        }) { IsBackground = true }; ear.Start(); return true;
    }
    /// Applications qui occupent le plus de mémoire, regroupées par programme.
    public static object Procs()
    {
        var g = new Dictionary<string, D>(StringComparer.OrdinalIgnoreCase);
        foreach (var p in System.Diagnostics.Process.GetProcesses())
            try
            {
                if (!g.TryGetValue(p.ProcessName, out var x)) g[p.ProcessName] = x = new D { ["name"] = p.ProcessName, ["mb"] = 0.0, ["n"] = 0, ["pid"] = p.Id };
                x["mb"] = (double)x["mb"] + p.PrivateMemorySize64 / 1048576.0; x["n"] = (int)x["n"] + 1;
            }
            catch { }
            finally { p.Dispose(); }
        var l = g.Values.OrderByDescending(x => (double)x["mb"]).Take(14).ToList();
        foreach (var x in l) { x["mb"] = (int)(double)x["mb"]; try { var exe = Wins.Exe((uint)(int)x["pid"]); x["exe"] = exe; var v = exe == null ? null : System.Diagnostics.FileVersionInfo.GetVersionInfo(exe).FileDescription; x["label"] = string.IsNullOrWhiteSpace(v) ? x["name"] : v.Trim(); } catch { x["label"] = x["name"]; } }
        return l;
    }
    public static object Outputs()
    {
        var l = new List<D>(); var e = (IMMDeviceEnumerator)new MMEnum();
        string def = null; if (e.GetDefaultAudioEndpoint(0, 1, out var dd) == 0 && dd != null) dd.GetId(out def);
        if (e.EnumAudioEndpoints(0, 1, out var c) != 0) return l;
        c.GetCount(out var n);
        for (int i = 0; i < n; i++)
        {
            c.Item(i, out var d); d.GetId(out var id); string name = id;
            if (d.OpenPropertyStore(0, out var ps) == 0) name = N.PropStr(ps, new N.PROPERTYKEY("a45c254e-df1c-4efd-8020-67d146a850e0", 14)) ?? id;
            l.Add(new D { ["id"] = id, ["name"] = name, ["on"] = id == def });
        }
        return l;
    }
    public static object SetOutput(string id) { var p = (IPolicyConfig)new PolicyClient(); for (int r = 0; r < 3; r++) p.SetDefaultEndpoint(id, r); return Outputs(); }

    // ── Luminosité : écran intégré (WMI) puis écrans externes (DDC/CI) ──
    static int GetBrightness()
    {
        try
        {
            using (var s = new ManagementObjectSearcher(@"root\WMI", "SELECT CurrentBrightness FROM WmiMonitorBrightness WHERE Active=TRUE"))
                foreach (ManagementObject o in s.Get()) return Convert.ToInt32(o["CurrentBrightness"]);
        }
        catch { }
        int r = -1; Ddc((h, mn, c, mx) => { if (r < 0 && mx > mn) r = (int)((c - mn) * 100 / (mx - mn)); });
        return r;
    }
    public static object SetBrightness(int v)
    {
        v = Math.Max(0, Math.Min(100, v)); bool ok = false;
        try
        {
            using (var s = new ManagementObjectSearcher(@"root\WMI", "SELECT * FROM WmiMonitorBrightnessMethods WHERE Active=TRUE"))
                foreach (ManagementObject o in s.Get()) { o.InvokeMethod("WmiSetBrightness", new object[] { (uint)1, (byte)v }); ok = true; }
        }
        catch { }
        Ddc((h, mn, c, mx) => { if (mx > mn) ok |= N.SetMonitorBrightness(h, mn + (uint)((mx - mn) * v / 100)); });
        return ok;
    }
    static void Ddc(Action<IntPtr, uint, uint, uint> f)
    {
        try
        {
            N.EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, (IntPtr m, IntPtr dc, ref N.RECT r, IntPtr l) =>
            {
                if (N.GetNumberOfPhysicalMonitorsFromHMONITOR(m, out var n) && n > 0)
                {
                    var a = new N.PHYSICAL_MONITOR[n];
                    if (N.GetPhysicalMonitorsFromHMONITOR(m, n, a))
                    {
                        foreach (var p in a) if (N.GetMonitorBrightness(p.h, out var mn, out var c, out var mx)) f(p.h, mn, c, mx);
                        N.DestroyPhysicalMonitors(n, a);
                    }
                }
                return true;
            }, IntPtr.Zero);
        }
        catch { }
    }

    // ── Wi-Fi et Bluetooth (API Windows officielles) ──
    /// Position donnée par Windows, si la personne l'autorise dans Paramètres > Confidentialité > Localisation. Sinon rien.
    [MethodImpl(MethodImplOptions.NoInlining)]
    public static object Where()
    {
        try
        {
            var a = Windows.Devices.Geolocation.Geolocator.RequestAccessAsync().AsTask(); if (!a.Wait(5000) || a.Result != Windows.Devices.Geolocation.GeolocationAccessStatus.Allowed) return null;
            var g = new Windows.Devices.Geolocation.Geolocator { DesiredAccuracy = Windows.Devices.Geolocation.PositionAccuracy.Default }; var t = g.GetGeopositionAsync(TimeSpan.FromHours(1), TimeSpan.FromSeconds(8)).AsTask(); if (!t.Wait(9500)) return null;
            var p = t.Result.Coordinate.Point.Position; return new D { ["lat"] = Math.Round(p.Latitude, 2), ["lon"] = Math.Round(p.Longitude, 2) };
        }
        catch { return null; }
    }
    public static T Wait<T>(Windows.Foundation.IAsyncOperation<T> op) { var t = op.AsTask(); if (!t.Wait(4000)) throw new TimeoutException(); return t.Result; }
    public static D RadioState(string kind)
    {
        try { return RadioCore(kind); } catch { return new D { ["available"] = false }; }
    }
    [MethodImpl(MethodImplOptions.NoInlining)]
    static D RadioCore(string kind)
    {
        var k = kind == "wifi" ? Windows.Devices.Radios.RadioKind.WiFi : Windows.Devices.Radios.RadioKind.Bluetooth;
        var r = Wait(Windows.Devices.Radios.Radio.GetRadiosAsync()).FirstOrDefault(x => x.Kind == k);
        var d = new D { ["available"] = r != null, ["on"] = r != null && r.State == Windows.Devices.Radios.RadioState.On };
        if (kind == "wifi")
        {
            var p = Windows.Networking.Connectivity.NetworkInformation.GetInternetConnectionProfile();
            d["name"] = p?.ProfileName; d["wired"] = p != null && !p.IsWlanConnectionProfile;
            var b = p?.GetSignalBars(); if (b != null) d["bars"] = (int)b.Value;
        }
        return d;
    }
    [MethodImpl(MethodImplOptions.NoInlining)]
    public static object SetRadio(string kind, bool on)
    {
        var k = kind == "wifi" ? Windows.Devices.Radios.RadioKind.WiFi : Windows.Devices.Radios.RadioKind.Bluetooth;
        Wait(Windows.Devices.Radios.Radio.RequestAccessAsync());
        foreach (var r in Wait(Windows.Devices.Radios.Radio.GetRadiosAsync()).Where(x => x.Kind == k))
            Wait(r.SetStateAsync(on ? Windows.Devices.Radios.RadioState.On : Windows.Devices.Radios.RadioState.Off));
        return RadioState(kind);
    }

    // ── Lecture en cours (Spotify, navigateur, etc.) ──
    static string lastTrack, lastArt;
    public static object Media(string cmd) { try { return MediaCore(cmd); } catch { return null; } }
    [MethodImpl(MethodImplOptions.NoInlining)]
    static object MediaCore(string cmd)
    {
        var mgr = Wait(Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager.RequestAsync());
        var s = mgr.GetCurrentSession(); if (s == null) return null;
        if (cmd == "toggle") Wait(s.TryTogglePlayPauseAsync());
        else if (cmd == "next") Wait(s.TrySkipNextAsync());
        else if (cmd == "prev") Wait(s.TrySkipPreviousAsync());
        var p = Wait(s.TryGetMediaPropertiesAsync()); var info = s.GetPlaybackInfo(); var tl = s.GetTimelineProperties();
        var key = p.Title + "|" + p.Artist;
        if (key != lastTrack || lastArt == null)
        {
            lastTrack = key; lastArt = null;
            try
            {
                if (p.Thumbnail != null)
                    using (var st = Wait(p.Thumbnail.OpenReadAsync()))
                    using (var ms = new MemoryStream())
                    {
                        var buf = new Windows.Storage.Streams.Buffer((uint)st.Size);
                        var t = st.ReadAsync(buf, (uint)st.Size, Windows.Storage.Streams.InputStreamOptions.None).AsTask(); t.Wait(3000);
                        var bytes = t.Result.ToArray(); lastArt = "data:" + (string.IsNullOrEmpty(st.ContentType) ? "image/png" : st.ContentType) + ";base64," + Convert.ToBase64String(bytes);
                    }
            }
            catch { }
        }
        return new D
        {
            ["title"] = p.Title, ["artist"] = p.Artist, ["art"] = lastArt, ["app"] = s.SourceAppUserModelId,
            ["playing"] = info.PlaybackStatus == Windows.Media.Control.GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing,
            ["pos"] = tl.Position.TotalSeconds, ["dur"] = tl.EndTime.TotalSeconds
        };
    }

    // ── Thème, éclairage nocturne, ne pas déranger ──
    const string Pers = @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize";
    const string Push = @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\PushNotifications";
    static bool Dark() => Convert.ToInt32(Registry.GetValue(Pers, "AppsUseLightTheme", 1) ?? 1) == 0;
    public static object SetDark(bool on)
    {
        Registry.SetValue(Pers, "AppsUseLightTheme", on ? 0 : 1, RegistryValueKind.DWord);
        Registry.SetValue(Pers, "SystemUsesLightTheme", on ? 0 : 1, RegistryValueKind.DWord);
        N.SendMessageTimeout((IntPtr)0xFFFF, 0x001A, IntPtr.Zero, "ImmersiveColorSet", 2, 200, out _);
        return Dark();
    }
    static bool night;
    public static object SetNight(bool on, int strength)
    {
        double k = Math.Max(0, Math.Min(100, strength)) / 100.0, g = on ? 1 - .22 * k : 1, b = on ? 1 - .48 * k : 1;
        var r = new N.RAMP { R = new ushort[256], G = new ushort[256], B = new ushort[256] };
        for (int i = 0; i < 256; i++) { r.R[i] = (ushort)(i * 257); r.G[i] = (ushort)(i * 257 * g); r.B[i] = (ushort)(i * 257 * b); }
        var dc = N.GetDC(IntPtr.Zero); bool ok = N.SetDeviceGammaRamp(dc, ref r); N.ReleaseDC(IntPtr.Zero, dc);
        if (ok) night = on; return ok && on;
    }
    static bool Focus() => Convert.ToInt32(Registry.GetValue(Push, "ToastEnabled", 1) ?? 1) == 0;
    public static object SetFocus(bool on) { Registry.SetValue(Push, "ToastEnabled", on ? 0 : 1, RegistryValueKind.DWord); return Focus(); }

    /// Image de l'écran de verrouillage de Windows.
    [MethodImpl(MethodImplOptions.NoInlining)]
    public static object LockImage(string path)
    {
        var f = Wait(Windows.Storage.StorageFile.GetFileFromPathAsync(path)); var t = Windows.System.UserProfile.LockScreen.SetImageFileAsync(f).AsTask();
        if (!t.Wait(6000)) throw new TimeoutException(); return true;
    }
    static object Try(Func<object> f) { try { return f(); } catch { return null; } }
    public static object Status() => new D
    {
        ["volume"] = Try(Vol), ["brightness"] = Try(() => GetBrightness()), ["wifi"] = RadioState("wifi"), ["bluetooth"] = RadioState("bluetooth"),
        ["battery"] = Try(Battery), ["dark"] = Try(() => Dark()), ["night"] = night, ["focus"] = Try(() => Focus())
    };

    [StructLayout(LayoutKind.Sequential)] struct POWER { public byte Ac, Flag, Percent, Saver; public int Left, Full; }
    [DllImport("kernel32")] static extern bool GetSystemPowerStatus(out POWER p);
    /// Batterie vue par Windows, toutes batteries réunies. Null seulement si le PC n'en a vraiment pas.
    public static object Battery()
    {
        if (!GetSystemPowerStatus(out var p) || p.Percent > 100 || (p.Flag != 255 && (p.Flag & 128) != 0)) return null;
        return new D { ["level"] = p.Percent / 100.0, ["charging"] = p.Ac == 1 };
    }
    static int tick; static string power;
    static void WatchPower() { if (tick++ % 8 != 0) return; var b = Battery() as D; var k = b == null ? "-" : b["level"] + "|" + b["charging"]; if (k == power) return; power = k; Program.Emit("battery", b); }

    static Timer poll; static string last;
    public static void Start()
    {
        poll = new Timer { Interval = 300 };
        poll.Tick += (s, e) =>
        {
            try { WatchPower(); } catch { }
            D v; try { v = Vol(); } catch { poll.Interval = 5000; return; }
            if (v == null) return; var k = v["v"] + "|" + v["mute"];
            if (k != last) { bool first = last == null; last = k; v["first"] = first; Program.Emit("volume", v); }
        };
        poll.Start();
    }
    public static void Stop() { if (night) SetNight(false, 0); }
}
