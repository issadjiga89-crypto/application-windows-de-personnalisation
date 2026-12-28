using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.CompilerServices;
using D = System.Collections.Generic.Dictionary<string, object>;

/// Centre de notifications de Windows : lecture et effacement, si Windows l'autorise.
static class Notifs
{
    [MethodImpl(MethodImplOptions.NoInlining)]
    public static object List()
    {
        var l = Windows.UI.Notifications.Management.UserNotificationListener.Current; var a = l.GetAccessStatus();
        if (a == Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus.Unspecified) a = Sys.Wait(l.RequestAccessAsync());
        if (a != Windows.UI.Notifications.Management.UserNotificationListenerAccessStatus.Allowed) return new D { ["ok"] = false };
        var o = new List<D>();
        foreach (var n in Sys.Wait(l.GetNotificationsAsync(Windows.UI.Notifications.NotificationKinds.Toast)))
        {
            try
            {
                string app = "", id = ""; try { app = n.AppInfo.DisplayInfo.DisplayName; id = n.AppInfo.AppUserModelId; } catch { }
                var t = new List<string>(); var b = n.Notification.Visual.GetBinding(Windows.UI.Notifications.KnownNotificationBindings.ToastGeneric);
                if (b != null) foreach (var x in b.GetTextElements()) if (!string.IsNullOrWhiteSpace(x.Text)) t.Add(x.Text);
                if (t.Count == 0 && app == "") continue;
                o.Add(new D { ["id"] = (long)n.Id, ["app"] = app, ["aumid"] = id, ["title"] = t.FirstOrDefault() ?? app, ["text"] = string.Join("\n", t.Skip(1)), ["at"] = n.CreationTime.ToUnixTimeMilliseconds() });
            }
            catch { }
        }
        return new D { ["ok"] = true, ["list"] = o.OrderByDescending(x => (long)x["at"]).Take(60).ToList() };
    }
    [MethodImpl(MethodImplOptions.NoInlining)]
    public static object Clear(long id)
    {
        var l = Windows.UI.Notifications.Management.UserNotificationListener.Current;
        if (id > 0) l.RemoveNotification((uint)id); else l.ClearNotifications(); return true;
    }
}
