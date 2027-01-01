using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using D = System.Collections.Generic.Dictionary<string, object>;

/// Moteur natif de Nacre. Dialogue en JSON (une ligne = un message) avec l'interface.
/// Quand l'interface se ferme ou plante, stdin se termine : tout est alors remis en place.
static class Program
{
    static readonly JavaScriptSerializer Js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 64 };
    static StreamWriter Out;
    static readonly object OutLock = new object();
    public static Control Ui;
    static readonly BlockingCollection<Action> Slow = new BlockingCollection<Action>();
    // Chaque ordre donné à une fenêtre a son propre fil : une application bloquée ne retarde ni les autres ni la barre des tâches.
    static readonly Dictionary<string, Func<D, object>> Win = new Dictionary<string, Func<D, object>>();
    static readonly Dictionary<string, Func<D, object>> Fast = new Dictionary<string, Func<D, object>>();
    static readonly Dictionary<string, Func<D, object>> Bg = new Dictionary<string, Func<D, object>>();

    [STAThread]
    static int Main(string[] args)
    {
        if (Array.IndexOf(args, "--restore") >= 0) { Desktop.RestoreFromFile(); return 0; }
        var utf8 = new UTF8Encoding(false);
        Out = new StreamWriter(Console.OpenStandardOutput(), utf8) { AutoFlush = true };
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
        Application.ThreadException += (s, e) => Emit("log", e.Exception.ToString());
        AppDomain.CurrentDomain.UnhandledException += (s, e) => { try { Desktop.Restore(); } catch { } };

        Ui = new Control(); Ui.CreateControl(); var _ = Ui.Handle;
        Register();
        for (int i = 0; i < 4; i++) Worker();
        var reader = new Thread(() =>
        {
            using (var r = new StreamReader(Console.OpenStandardInput(), utf8))
            {
                string line;
                while ((line = r.ReadLine()) != null) { try { Handle(line); } catch (Exception e) { Emit("log", e.Message); } }
            }
            Ui.BeginInvoke((Action)Application.Exit);
            // Fermeture impossible (une application bloquée nous retient) : la barre des tâches revient quand même
            Thread.Sleep(6000); try { Desktop.Rescue(); } catch { } Environment.Exit(1);
        }) { IsBackground = true };
        reader.Start();
        // Gardien : si le moteur se bloque, la barre des tâches de Windows revient d'elle-même
        new Thread(() =>
        {
            for (int late = 0, seen = -1; ; )
            {
                Thread.Sleep(2000); bool ok = false;
                // Des ordres attendent et aucun n'avance : un fil de plus, plutôt que de tout faire attendre
                if (Slow.Count > 0 && done == seen && workers < 12) Worker(); seen = done;
                using (var ev = new ManualResetEventSlim()) { try { Ui.BeginInvoke((Action)(() => { ok = true; try { ev.Set(); } catch { } })); ev.Wait(3000); } catch { return; } }
                late = ok ? 0 : late + 1; if (late == 2) { Desktop.Emergency(); Emit("log", "moteur bloqué : barre des tâches rendue"); }
            }
        }) { IsBackground = true }.Start();
        Safe(Wins.Start); Safe(Desktop.Start); Safe(Sys.Start);
        Emit("ready", new D { ["os"] = Environment.OSVersion.Version.ToString() });
        Application.Run();
        Desktop.Restore(); Sys.Stop();
        return 0;
    }

    static int workers, done;
    static void Worker()
    {
        workers++; var t = new Thread(() => { foreach (var a in Slow.GetConsumingEnumerable()) { a(); Interlocked.Increment(ref done); } }) { IsBackground = true };
        t.SetApartmentState(ApartmentState.STA); t.Start();
    }
    public static void Safe(Action a) { try { a(); } catch (Exception e) { Emit("log", e.ToString()); } }

    static void Handle(string line)
    {
        var msg = Js.Deserialize<D>(line);
        var id = msg["id"]; var m = (string)msg["m"];
        var a = msg.TryGetValue("a", out var x) && x is D d ? d : new D();
        void Run(Func<D, object> f)
        {
            try { Send(new D { ["id"] = id, ["r"] = f(a) }); }
            catch (Exception e) { Send(new D { ["id"] = id, ["e"] = e.Message }); }
        }
        if (Fast.TryGetValue(m, out var ff)) Ui.BeginInvoke((Action)(() => Run(ff)));
        else if (Win.TryGetValue(m, out var wf)) new Thread(() => { Run(wf); Wins.Refresh(); }) { IsBackground = true }.Start();
        else if (Bg.TryGetValue(m, out var bf)) Slow.Add(() => Run(bf));
        else Send(new D { ["id"] = id, ["e"] = "commande inconnue: " + m });
    }
    static void Send(object o) { var s = Js.Serialize(o); lock (OutLock) { try { Out.WriteLine(s); } catch { } } }
    public static void Emit(string ev, object data) => Send(new D { ["ev"] = ev, ["d"] = data });
    /// Depuis un crochet clavier ou souris : on n'y attend jamais, sinon tout le PC attendrait avec nous.
    public static void Later(string ev, object data) => ThreadPool.QueueUserWorkItem(_ => Emit(ev, data));

    public static string S(D a, string k) => a.TryGetValue(k, out var v) ? v?.ToString() : null;
    public static int I(D a, string k, int def = 0) => a.TryGetValue(k, out var v) && v != null ? Convert.ToInt32(Convert.ToDouble(v)) : def;
    public static bool B(D a, string k) => a.TryGetValue(k, out var v) && v is bool b && b;
    public static IntPtr H(D a, string k = "hwnd") => a.TryGetValue(k, out var v) && v != null ? new IntPtr(Convert.ToInt64(v)) : IntPtr.Zero;

    static void Register()
    {
        Fast["ping"] = a => "pong";
        Fast["ignore"] = a => { Wins.SetIgnored((System.Collections.IEnumerable)a["hwnds"]); return true; };
        Fast["windows"] = a => Wins.List();
        Fast["foreground"] = a => Wins.Foreground();
        Win["activate"] = a => Wins.Activate(H(a));
        Win["minimize"] = a => { Wins.Guard(H(a)); return Wins.Minimize(H(a), B(a, "quiet")); };
        Win["show"] = a => Wins.Show(H(a), B(a, "quiet"));
        Win["look"] = a => Wins.Look((System.Collections.IEnumerable)a["hwnds"]);
        Fast["deskMenu"] = a => DeskMenu.Set(B(a, "on"));
        Fast["lights"] = a => { bool rd = B(a, "round"); var r = Lights.Set(B(a, "on"), rd, I(a, "pid")); if (rd || B(a, "on")) Wins.Again(); return r; };
        Fast["deskIcons"] = a => Desktop.DeskIcons(B(a, "show"));
        Bg["procs"] = a => Sys.Procs();
        Fast["peak"] = a => Sys.Peak(B(a, "on"));
        Bg["iconGrid"] = a => DeskMenu.Grid();
        Bg["iconMove"] = a => DeskMenu.Move((System.Collections.IEnumerable)a["list"]);
        Bg["deskState"] = a => DeskMenu.State();
        Bg["deskDo"] = a => DeskMenu.Do(S(a, "op"), I(a, "x"), I(a, "y"));
        Fast["thumbs"] = a => Thumbs.Show((System.Collections.IEnumerable)a["list"]);
        Fast["thumbsOff"] = a => Thumbs.Hide();
        Bg["icons"] = a => Desktop.Icons();
        Bg["behind"] = a => Desktop.Behind(H(a), I(a, "x"), I(a, "y"), I(a, "w"), I(a, "h"), a.TryGetValue("last", out var l) && l != null ? (long)Convert.ToDouble(l) : 0);
        Win["toggleMax"] = a => { var h = H(a); Wins.Guard(h); N.ShowWindowAsync(h, N.IsZoomed(h) ? 9 : 3); return true; };
        Fast["allowed"] = a => { Wins.Guard(H(a)); return true; };
        Win["keysTo"] = a => Wins.KeysTo(H(a), S(a, "combo"));
        Win["restoreAll"] = a => Wins.RestoreAll();
        Win["fit"] = a => Wins.Fit(H(a), I(a, "top"), I(a, "gap"));
        Fast["iconsTop"] = a => Desktop.IconsTop(I(a, "top"), I(a, "bottom"));
        Win["close"] = a => { Wins.Guard(H(a)); return N.PostMessage(H(a), 0x0112, (IntPtr)0xF060, IntPtr.Zero); };
        Win["snap"] = a => Wins.Snap(H(a), S(a, "zone"), I(a, "gap"));
        Bg["capwin"] = a => Wins.Capture(H(a), I(a, "max", 0));
        Bg["capture"] = a => Desktop.Capture(I(a, "x"), I(a, "y"), I(a, "w"), I(a, "h"), I(a, "div", 2));
        Fast["keys"] = a => Input.Keys(S(a, "combo"));
        Fast["type"] = a => Input.Type(S(a, "text"));
        Fast["winTap"] = a => Input.WinKeys(B(a, "on"), B(a, "x"));
        Bg["tray"] = a => Tray.List();
        Bg["trayClick"] = a => Tray.Click((long)Convert.ToDouble(a["hwnd"]), (long)Convert.ToDouble(a["uid"]), S(a, "how"), B(a, "direct"));
        Bg["shell"] = a => Shell.Do(S(a, "what"));
        Bg["open"] = a => Shell.Open(S(a, "file"), S(a, "args"), B(a, "admin"), S(a, "dir"));

        Fast["taskbar"] = a => Desktop.Taskbar(B(a, "hide"));
        Fast["reserve"] = a => Desktop.Reserve(I(a, "top"), I(a, "bottom"), I(a, "left"), I(a, "right"));
        Fast["attachWallpaper"] = a => Desktop.Attach(H(a), I(a, "x"), I(a, "y"), I(a, "w"), I(a, "h"));
        Bg["staticWallpaper"] = a => N.SystemParametersInfo(20, 0, S(a, "path"), 3);
        Fast["getWallpaper"] = a => Desktop.CurrentWallpaper();
        Bg["refreshDesktop"] = a => { Desktop.RefreshDesktop(); return true; };

        Bg["apps"] = a => ShellApi.Apps();
        Bg["icon"] = a => ShellApi.Icon(S(a, "path"), I(a, "size", 128));
        Bg["files"] = a => ShellApi.Files(S(a, "q"), I(a, "max", 10));
        Bg["sante"] = a => { var p = System.Diagnostics.Process.GetCurrentProcess(); return new D { ["gdi"] = N.GetGuiResources(p.Handle, 0), ["user"] = N.GetGuiResources(p.Handle, 1), ["mo"] = p.PrivateMemorySize64 / 1048576, ["fils"] = p.Threads.Count, ["file"] = Slow.Count }; };
        Bg["deskSelection"] = a => ShellApi.DeskSelection();
        Bg["where"] = a => Sys.Where();
        Bg["trash"] = a => ShellApi.Trash();
        Bg["emptyTrash"] = a => { N.SHEmptyRecycleBin(IntPtr.Zero, null, 0); return ShellApi.Trash(); };

        Bg["status"] = a => Sys.Status();
        Bg["volume"] = a => Sys.SetVolume(I(a, "v"));
        Bg["mute"] = a => Sys.SetMute(B(a, "on"));
        Bg["outputs"] = a => Sys.Outputs();
        Bg["setOutput"] = a => Sys.SetOutput(S(a, "id"));
        Bg["brightness"] = a => Sys.SetBrightness(I(a, "v"));
        Bg["radio"] = a => Sys.SetRadio(S(a, "kind"), B(a, "on"));
        Fast["widgetLayer"] = a => Desktop.WidgetLayer(H(a));
        Bg["notifs"] = a => Notifs.List();
        Bg["notifClear"] = a => Notifs.Clear(I(a, "id"));
        Bg["lockImage"] = a => Sys.LockImage(S(a, "path"));
        Bg["net"] = a => Net.State();
        Bg["wifiList"] = a => Net.Wifi(B(a, "scan"));
        Bg["wifiConnect"] = a => Net.Connect(S(a, "ssid"), S(a, "key"));
        Bg["wifiDisconnect"] = a => Net.Disconnect();
        Bg["btList"] = a => Net.Bluetooth();
        Bg["power"] = a => Power.Read();
        Bg["powerSet"] = a => Power.Set(S(a, "k"), I(a, "v"));
        Bg["powerMode"] = a => Power.SetMode(S(a, "mode"));
        Bg["media"] = a => Sys.Media(S(a, "cmd"));
        Bg["dark"] = a => Sys.SetDark(B(a, "on"));
        Bg["night"] = a => Sys.SetNight(B(a, "on"), I(a, "strength", 50));
        Fast["focus"] = a => Sys.SetFocus(B(a, "on"));
        Fast["lock"] = a => N.LockWorkStation();
        Bg["sleep"] = a => N.SetSuspendState(false, false, false);
    }
}
