using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Security;
using System.Text;
using System.Threading;
using D = System.Collections.Generic.Dictionary<string, object>;

/// Réseaux Wi-Fi à portée (API WLAN de Windows) et appareils Bluetooth associés.
static class Net
{
    [DllImport("wlanapi")] static extern uint WlanOpenHandle(uint v, IntPtr r, out uint nv, out IntPtr h);
    [DllImport("wlanapi")] static extern uint WlanCloseHandle(IntPtr h, IntPtr r);
    [DllImport("wlanapi")] static extern uint WlanEnumInterfaces(IntPtr h, IntPtr r, out IntPtr l);
    [DllImport("wlanapi")] static extern uint WlanScan(IntPtr h, ref Guid g, IntPtr ssid, IntPtr ie, IntPtr r);
    [DllImport("wlanapi")] static extern uint WlanGetAvailableNetworkList(IntPtr h, ref Guid g, uint f, IntPtr r, out IntPtr l);
    [DllImport("wlanapi")] static extern uint WlanConnect(IntPtr h, ref Guid g, ref CONNECT p, IntPtr r);
    [DllImport("wlanapi")] static extern uint WlanDisconnect(IntPtr h, ref Guid g, IntPtr r);
    [DllImport("wlanapi", CharSet = CharSet.Unicode)] static extern uint WlanSetProfile(IntPtr h, ref Guid g, uint f, string xml, string sec, bool over, IntPtr r, out uint why);
    [DllImport("wlanapi", CharSet = CharSet.Unicode)] static extern uint WlanDeleteProfile(IntPtr h, ref Guid g, string name, IntPtr r);
    [DllImport("wlanapi")] static extern void WlanFreeMemory(IntPtr p);
    [StructLayout(LayoutKind.Sequential)] struct CONNECT { public int mode; [MarshalAs(UnmanagedType.LPWStr)] public string profile; public IntPtr ssid, bssids; public int bssType; public uint flags; }

    class Entry { public string Ssid, Profile; public byte[] Raw; public int Signal, Auth, Cipher; public bool Secure, On, Known; }

    static T With<T>(Func<IntPtr, Guid, T> f)
    {
        uint e = WlanOpenHandle(2, IntPtr.Zero, out _, out var h); if (e != 0) throw new Exception("wlan " + e);
        try
        {
            e = WlanEnumInterfaces(h, IntPtr.Zero, out var l); if (e != 0) throw new Exception("wlan " + e);
            try
            {
                int n = Marshal.ReadInt32(l); if (n == 0) throw new Exception("sans-carte");
                // L'interface connectée d'abord, sinon la première
                int pick = 0; for (int i = 0; i < n; i++) if (Marshal.ReadInt32(l, 8 + i * 532 + 528) == 1) { pick = i; break; }
                var g = (Guid)Marshal.PtrToStructure(IntPtr.Add(l, 8 + pick * 532), typeof(Guid));
                return f(h, g);
            }
            finally { WlanFreeMemory(l); }
        }
        finally { WlanCloseHandle(h, IntPtr.Zero); }
    }
    static List<Entry> Read(IntPtr h, Guid g)
    {
        var o = new List<Entry>(); uint e = WlanGetAvailableNetworkList(h, ref g, 0, IntPtr.Zero, out var l);
        if (e == 5) throw new Exception("localisation"); // Windows 11 récent : la liste exige l'accès à la position
        if (e != 0) throw new Exception("wlan " + e);
        try
        {
            int n = Marshal.ReadInt32(l);
            for (int i = 0; i < n; i++)
            {
                var p = IntPtr.Add(l, 8 + i * 628); int len = Math.Min(32, Marshal.ReadInt32(p, 512)); if (len <= 0) continue; // réseau caché
                var raw = new byte[len]; Marshal.Copy(IntPtr.Add(p, 516), raw, 0, len); int fl = Marshal.ReadInt32(p, 620);
                o.Add(new Entry { Profile = Marshal.PtrToStringUni(p), Raw = raw, Ssid = Encoding.UTF8.GetString(raw), Signal = Marshal.ReadInt32(p, 604), Secure = Marshal.ReadInt32(p, 608) != 0, Auth = Marshal.ReadInt32(p, 612), Cipher = Marshal.ReadInt32(p, 616), On = (fl & 1) != 0, Known = (fl & 2) != 0 });
            }
        }
        finally { WlanFreeMemory(l); }
        return o;
    }
    public static object Wifi(bool scan) => With((h, g) =>
    {
        if (scan) { WlanScan(h, ref g, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero); Thread.Sleep(3200); }
        return Read(h, g).GroupBy(x => x.Ssid).Select(k => new { a = k.OrderByDescending(x => x.On).ThenByDescending(x => x.Known).First(), s = k.Max(x => x.Signal), on = k.Any(x => x.On), known = k.Any(x => x.Known) })
            .OrderByDescending(x => x.on).ThenByDescending(x => x.known).ThenByDescending(x => x.s).Take(30)
            .Select(x => new D { ["ssid"] = x.a.Ssid, ["signal"] = x.s, ["secure"] = x.a.Secure, ["on"] = x.on, ["known"] = x.known, ["easy"] = !x.a.Secure || Kind(x.a) != null }).ToList();
    });
    static string Kind(Entry e) => e.Auth == 7 ? "WPA2PSK" : e.Auth == 4 ? "WPAPSK" : e.Auth == 9 ? "WPA3SAE" : null;
    static string Xml(Entry e, string key)
    {
        string name = SecurityElement.Escape(e.Ssid), hex = BitConverter.ToString(e.Raw).Replace("-", "");
        string sec = e.Secure
            ? $"<authEncryption><authentication>{Kind(e)}</authentication><encryption>{(e.Cipher == 2 ? "TKIP" : "AES")}</encryption><useOneX>false</useOneX></authEncryption><sharedKey><keyType>passPhrase</keyType><protected>false</protected><keyMaterial>{SecurityElement.Escape(key)}</keyMaterial></sharedKey>"
            : "<authEncryption><authentication>open</authentication><encryption>none</encryption><useOneX>false</useOneX></authEncryption>";
        return $"<?xml version=\"1.0\"?><WLANProfile xmlns=\"http://www.microsoft.com/networking/WLAN/profile/v1\"><name>{name}</name><SSIDConfig><SSID><hex>{hex}</hex><name>{name}</name></SSID></SSIDConfig><connectionType>ESS</connectionType><connectionMode>{(e.Secure ? "auto" : "manual")}</connectionMode><MSM><security>{sec}</security></MSM></WLANProfile>";
    }
    /// Renvoie "ok", "cle" (mot de passe demandé), "refus" (mot de passe faux ou réseau injoignable) ou "entreprise".
    public static object Connect(string ssid, string key) => With((h, g) =>
    {
        var e = Read(h, g).Where(x => x.Ssid == ssid).OrderByDescending(x => x.Known).ThenByDescending(x => x.Signal).FirstOrDefault(); if (e == null) return "absent";
        string profile = e.Profile; bool created = false;
        if (!e.Known || !string.IsNullOrEmpty(key))
        {
            if (e.Secure && Kind(e) == null) return "entreprise";
            if (e.Secure && string.IsNullOrEmpty(key)) return "cle";
            if (e.Secure && (key.Length < 8 || key.Length > 63)) return "refus";
            string xml = Xml(e, key); uint r = WlanSetProfile(h, ref g, 0, xml, null, true, IntPtr.Zero, out _);
            if (r == 5) r = WlanSetProfile(h, ref g, 2, xml, null, true, IntPtr.Zero, out _);
            if (r != 0) return "refus"; profile = e.Ssid; created = !e.Known;
        }
        var c = new CONNECT { mode = 0, profile = profile, bssType = 1 };
        if (WlanConnect(h, ref g, ref c, IntPtr.Zero) == 0)
            for (int i = 0; i < 24; i++) { Thread.Sleep(500); if (Read(h, g).Any(x => x.Ssid == ssid && x.On)) return "ok"; }
        if (created) WlanDeleteProfile(h, ref g, profile, IntPtr.Zero); // ne pas garder un mot de passe faux
        return "refus";
    });
    public static object Disconnect() => With((h, g) => WlanDisconnect(h, ref g, IntPtr.Zero) == 0);

    [MethodImpl(MethodImplOptions.NoInlining)]
    public static object Bluetooth()
    {
        const string K = "System.Devices.Aep.IsConnected"; var o = new Dictionary<string, D>();
        foreach (var sel in new[] { Windows.Devices.Bluetooth.BluetoothDevice.GetDeviceSelectorFromPairingState(true), Windows.Devices.Bluetooth.BluetoothLEDevice.GetDeviceSelectorFromPairingState(true) })
            foreach (var d in Sys.Wait(Windows.Devices.Enumeration.DeviceInformation.FindAllAsync(sel, new[] { K })))
            {
                if (string.IsNullOrWhiteSpace(d.Name)) continue; bool on = d.Properties.TryGetValue(K, out var v) && v is bool b && b;
                if (!o.TryGetValue(d.Name, out var x)) o[d.Name] = new D { ["name"] = d.Name, ["on"] = on }; else if (on) x["on"] = true;
            }
        return o.Values.OrderByDescending(x => (bool)x["on"]).ThenBy(x => (string)x["name"]).ToList();
    }

    /// État résumé pour la barre : câble, Wi-Fi avec sa force, ou rien ; et si Internet répond.
    [MethodImpl(MethodImplOptions.NoInlining)]
    static D Link()
    {
        var p = Windows.Networking.Connectivity.NetworkInformation.GetInternetConnectionProfile();
        if (p == null)
        {
            // Pas de connexion « principale » : une carte peut malgré tout être reliée (portail Wi-Fi Zone, réseau local, bascule en cours)
            foreach (var q in Windows.Networking.Connectivity.NetworkInformation.GetConnectionProfiles()) if (q.GetNetworkConnectivityLevel() != Windows.Networking.Connectivity.NetworkConnectivityLevel.None) { p = q; break; }
            if (p == null) return new D { ["kind"] = "none", ["internet"] = false };
        }
        var b = p.GetSignalBars(); bool w = p.IsWlanConnectionProfile;
        bool cher = false; try { var q = p.GetConnectionCost(); cher = q.NetworkCostType == Windows.Networking.Connectivity.NetworkCostType.Fixed || q.NetworkCostType == Windows.Networking.Connectivity.NetworkCostType.Variable; } catch { }
        return new D { ["metered"] = cher || p.IsWwanConnectionProfile, ["kind"] = w ? "wifi" : p.IsWwanConnectionProfile ? "mobile" : "lan", ["name"] = p.ProfileName, ["bars"] = b != null ? (int)b.Value : 0, ["internet"] = p.GetNetworkConnectivityLevel() == Windows.Networking.Connectivity.NetworkConnectivityLevel.InternetAccess };
    }
    public static object State()
    {
        D l; try { l = Link(); } catch { l = null; }
        return new D { ["link"] = l, ["wifi"] = Sys.RadioState("wifi"), ["bluetooth"] = Sys.RadioState("bluetooth") };
    }
}

/// Délais d'extinction de l'écran et de mise en veille, mode d'alimentation.
static class Power
{
    [DllImport("powrprof")] static extern uint PowerGetActiveScheme(IntPtr r, out IntPtr g);
    [DllImport("powrprof")] static extern uint PowerSetActiveScheme(IntPtr r, ref Guid g);
    [DllImport("powrprof")] static extern uint PowerReadACValueIndex(IntPtr r, ref Guid s, ref Guid sub, ref Guid k, out uint v);
    [DllImport("powrprof")] static extern uint PowerReadDCValueIndex(IntPtr r, ref Guid s, ref Guid sub, ref Guid k, out uint v);
    [DllImport("powrprof")] static extern uint PowerWriteACValueIndex(IntPtr r, ref Guid s, ref Guid sub, ref Guid k, uint v);
    [DllImport("powrprof")] static extern uint PowerWriteDCValueIndex(IntPtr r, ref Guid s, ref Guid sub, ref Guid k, uint v);
    [DllImport("powrprof")] static extern uint PowerGetEffectiveOverlayScheme(out Guid g);
    [DllImport("powrprof")] static extern uint PowerSetActiveOverlayScheme(Guid g);
    [DllImport("kernel32")] static extern IntPtr LocalFree(IntPtr p);
    static readonly Guid Video = new Guid("7516b95f-f776-4464-8c53-06167f40cc99"), VideoIdle = new Guid("3c0bc021-c8a8-4e07-a973-6b14cbcb2b7e"), Sleep = new Guid("238c9fa8-0aad-41ed-83f4-97be242c8f20"), Standby = new Guid("29f6c1db-86da-48c5-9fdb-f2b67b1f44da");
    static readonly Guid Eco = new Guid("961cc777-2547-4f9d-8174-7d86181b8a7a"), Mid = Guid.Empty, Max = new Guid("ded574b5-45a0-4f42-8737-46345c09c238");
    static Guid Scheme() { uint e = PowerGetActiveScheme(IntPtr.Zero, out var p); if (e != 0) throw new Exception("alimentation " + e); try { return (Guid)Marshal.PtrToStructure(p, typeof(Guid)); } finally { LocalFree(p); } }
    static object Get(Guid s, Guid sub, Guid k, bool dc) { uint v; uint e = dc ? PowerReadDCValueIndex(IntPtr.Zero, ref s, ref sub, ref k, out v) : PowerReadACValueIndex(IntPtr.Zero, ref s, ref sub, ref k, out v); return e == 0 ? (object)(int)(v / 60) : null; }
    static string Mode() { try { return PowerGetEffectiveOverlayScheme(out var g) != 0 ? null : g == Eco ? "eco" : g == Max ? "max" : "mid"; } catch (EntryPointNotFoundException) { return null; } }
    public static object Read() { var s = Scheme(); return new D { ["screenDc"] = Get(s, Video, VideoIdle, true), ["screenAc"] = Get(s, Video, VideoIdle, false), ["sleepDc"] = Get(s, Sleep, Standby, true), ["sleepAc"] = Get(s, Sleep, Standby, false), ["mode"] = Mode() }; }
    /// k : screenDc, screenAc, sleepDc ou sleepAc ; v en minutes, 0 = jamais.
    public static object Set(string k, int v)
    {
        var s = Scheme(); bool dc = k.EndsWith("Dc"); Guid sub = k.StartsWith("screen") ? Video : Sleep, key = k.StartsWith("screen") ? VideoIdle : Standby; uint sec = (uint)Math.Max(0, Math.Min(600, v)) * 60;
        uint e = dc ? PowerWriteDCValueIndex(IntPtr.Zero, ref s, ref sub, ref key, sec) : PowerWriteACValueIndex(IntPtr.Zero, ref s, ref sub, ref key, sec);
        if (e != 0) throw new Exception("alimentation " + e); PowerSetActiveScheme(IntPtr.Zero, ref s); return Read();
    }
    public static object SetMode(string m) { uint e = PowerSetActiveOverlayScheme(m == "eco" ? Eco : m == "max" ? Max : Mid); if (e != 0) throw new Exception("alimentation " + e); return Read(); }
}
