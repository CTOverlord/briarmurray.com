@echo off
setlocal EnableExtensions
title Briar's Learning status card
rem Briar's Learning status card (README, "Status card"). Sets itself up for whoever is signed in, with no administrator.
rem It builds the small program after the last line of this script with the .NET Framework compiler that comes with
rem Windows, starts it now and at every sign-in, and checks it is running. The program draws a card on the desktop
rem background saying whether YouTube and Roblox are locked or open, and opens Briar's Learning at sign-in while the
rem lock is shut. It never changes the lock, Chrome, her progress or her files. status-card-remove.cmd takes it off.
rem tools/build.py makes the published file: this script, then StatusCard.cs with the goal and free days written in.
set "DEST=%LOCALAPPDATA%\BriarsLearning\StatusCard"
set "EXE=%DEST%\BriarsStatusCard.exe"
set "SELF=%~f0"
echo.
echo   Briar's Learning status card
echo   ----------------------------
echo   Setting it up. This takes a few seconds.
if not exist "%DEST%" mkdir "%DEST%"
if not exist "%DEST%" goto fail
taskkill /f /im BriarsStatusCard.exe >nul 2>&1
timeout /t 2 /nobreak >nul
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" set "CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not exist "%CSC%" goto nocsc
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -Command "$s=[IO.File]::ReadAllText($env:SELF); $i=$s.LastIndexOf('//==STATUS'+'-CARD-SOURCE=='); if ($i -lt 0) { exit 1 }; [IO.File]::WriteAllText($env:DEST+'\StatusCard.cs', $s.Substring($i))"
if errorlevel 1 goto fail
"%CSC%" /nologo /target:winexe /optimize+ /r:System.Drawing.dll /out:"%EXE%" "%DEST%\StatusCard.cs" > "%DEST%\build-log.txt" 2>&1
if errorlevel 1 goto buildfail
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v "BriarsStatusCard" /t REG_SZ /d "\"%EXE%\"" /f >nul
if errorlevel 1 goto fail
start "" "%EXE%" /installed
timeout /t 8 /nobreak >nul
tasklist /fi "imagename eq BriarsStatusCard.exe" 2>nul | find /i "BriarsStatusCard.exe" >nul
if errorlevel 1 goto blocked
echo.
echo   Done. Her desktop background now shows a card saying whether
echo   YouTube and Roblox are locked or open. It keeps itself up to date,
echo   starts by itself whenever she signs in, and while the lock is shut
echo   it opens Briar's Learning for her when she signs in.
echo.
echo   The card appears within a minute. Press any key to close this window.
pause >nul
exit /b 0

:nocsc
echo.
echo   This laptop is missing the part of Windows the status card is built
echo   with, the .NET Framework compiler. Nothing was changed.
goto end

:buildfail
echo.
echo   The status card could not be built, so nothing else was changed.
echo   Take a photo of this window for Claude:
echo.
type "%DEST%\build-log.txt"
goto end

:blocked
echo.
echo   The status card was set up, but it did not start. Windows may have
echo   stopped it. Take a photo of this window for Claude.
goto end

:fail
echo.
echo   Something went wrong part way through. Take a photo of this window
echo   for Claude.

:end
echo.
echo   Press any key to close this window.
pause >nul
exit /b 1

//==STATUS-CARD-SOURCE==
// Briar's Learning status card. Source: projects/briar-learning/tools/status-card/StatusCard.cs (README, "Status card").
// status-card.cmd builds it on her laptop with the .NET Framework compiler that comes with Windows. That compiler only
// knows C# 5: no $"" strings, no ?. or nameof, no => members. tools/build.py writes in the goal and the free days.
//
// Every two minutes it asks her NextDNS profile, as the device "StatusCard", whether www.youtube.com and www.roblox.com
// are blocked, and when they are, whether www.example.com is too (the full lock from 11 December 2026 blocks every site
// but Briar's Learning; the older lock only YouTube and Roblox). It draws a card saying so in the top right of her own
// desktop background. When she signs in, or opens
// the laptop after half an hour or more asleep, and the lock is shut, it also opens Briar's Learning. It never changes
// the lock, Chrome, her progress or her files.
//   BriarsStatusCard.exe              run (started at every sign-in from HKCU\...\CurrentVersion\Run)
//   BriarsStatusCard.exe /installed   run, but do not open the app (the installer starts it this way)
//   BriarsStatusCard.exe /remove      put her own background back (status-card-remove.cmd does the rest)
//   BriarsStatusCard.exe /preview DIR [/doh URL] [/base IMAGE] [/size WxH]   draw every card into DIR, change nothing
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Globalization;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using Microsoft.Win32;

[assembly: AssemblyTitle("Briar's Learning status card")]
[assembly: AssemblyProduct("Briar's Learning status card")]
[assembly: AssemblyDescription("Shows on the desktop background whether her laptop's internet is locked or open")]
[assembly: AssemblyVersion("1.1.0.0")]

static class StatusCard
{
    const int Goal = 100;   // from app/js/00-core.js, written in by tools/build.py
    static readonly Dictionary<string, string> FreeDays = new Dictionary<string, string>
    {
        { "2026-12-25", "Christmas Day" },
        { "2026-12-28", "Boxing Day" },
        { "2027-01-01", "New Year's Day" },
        { "2027-01-04", "Day after New Year's Day" },
        { "2027-02-08", "Waitangi Day" },
        { "2027-03-26", "Good Friday" },
        { "2027-03-29", "Easter Monday" },
        { "2027-03-30", "Easter Tuesday" },
        { "2027-04-26", "Anzac Day" },
        { "2027-06-07", "King's Birthday" },
        { "2027-06-25", "Matariki" },
        { "2027-10-25", "Labour Day" },
        { "2027-12-27", "Christmas Day" },
        { "2027-12-28", "Boxing Day" },
    };

    enum Lock { Unknown, Locked, Open }
    // true when the lock shuts every site but Briar's Learning (the full lock); false when only YouTube and Roblox
    static bool FullLock = true;

    sealed class Card
    {
        public readonly string Kind, Icon, Head, Body, Small;
        public readonly Color Colour;
        public Card(string kind, Color colour, string icon, string head, string body, string small)
        {
            Kind = kind; Colour = colour; Icon = icon; Head = head; Body = body; Small = small;
        }
        public string Key { get { return Kind + "|" + Head + "|" + Body; } }
    }

    static readonly Color Red = Color.FromArgb(198, 40, 40), Green = Color.FromArgb(46, 125, 50), Grey = Color.FromArgb(84, 110, 122);
    const string IconLocked = "\uE72E", IconOpen = "\uE785", IconUnknown = "\uE7BA";   // Segoe Fluent Icons / Segoe MDL2 Assets
    const string DesktopKey = @"HKEY_CURRENT_USER\Control Panel\Desktop";
    const uint SPI_SETDESKWALLPAPER = 0x0014, SPIF_UPDATEINIFILE = 0x01, SPIF_SENDCHANGE = 0x02;

    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool SystemParametersInfo(uint action, uint param, string value, uint flags);
    [DllImport("user32.dll")]
    static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")]
    static extern int GetSystemMetrics(int index);

    static string Dir, LogPath, SettingsPath, lastLogged, lastDrawnKey, iconFont, baseCacheKey;
    static bool iconFontChecked;
    static Bitmap baseCache;
    static readonly Dictionary<string, string> Settings = new Dictionary<string, string>();

    [STAThread]
    static int Main(string[] args)
    {
        try { SetProcessDPIAware(); } catch { }   // so the screen size is in real pixels
        ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072;   // TLS 1.2
        string mode = args.Length > 0 ? args[0].ToLowerInvariant() : "";
        if (mode == "/preview") return Preview(args);
        if (mode != "" && mode != "/installed" && mode != "/remove") return 2;   // an argument it doesn't know: change nothing
        Dir =Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BriarsLearning", "StatusCard");
        Directory.CreateDirectory(Dir);
        LogPath = Path.Combine(Dir, "log.txt");
        SettingsPath = Path.Combine(Dir, "settings.txt");
        LoadSettings();
        if (mode == "/remove") { Remove(); return 0; }
        bool first;
        using (Mutex one = new Mutex(true, @"Local\BriarsLearningStatusCard", out first))
        {
            if (!first) return 0;   // already running
            try { Run(mode == "/installed"); }
            catch (Exception e) { Log("stopped: " + e); return 1; }
        }
        return 0;
    }

    // ---------- the loop ----------

    static void Run(bool justInstalled)
    {
        DateTime start = DateTime.Now;
        string doh = FindDoh();
        Log("started " + (justInstalled ? "by the installer" : "at sign-in") + "; checking " +
            (doh != null ? "through her NextDNS profile" : "with Windows' own lookups (no NextDNS setting found)"));
        bool appDone = justInstalled;
        DateTime lastGood = ParseTime(Get("LastGood"));
        Lock lastState = ParseLock(Get("LastState"));
        Card shown = null;
        DateTime shownAt = DateTime.MinValue;
        Size shownSize = Size.Empty;
        while (true)
        {
            Lock now = CheckLock(doh);
            DateTime t = DateTime.Now;
            if (now != Lock.Unknown)
            {
                if (now != lastState) Log("the lock: " + (now == Lock.Locked ? (FullLock ? "locked (every site but the app)" : "locked (YouTube and Roblox)") : "open"));
                lastState = now; lastGood = t;
                Set("LastState", now.ToString()); Set("LastGood", t.ToString("o", CultureInfo.InvariantCulture)); SaveSettings();
            }
            if (!appDone && now == Lock.Locked) { appDone = true; OpenApp(); }
            if (!appDone && now == Lock.Open) appDone = true;   // open: nothing to remind her of
            if (!appDone && (t - start).TotalMinutes >= 10) { appDone = true; Log("did not open Briar's Learning: the lock could not be checked in the first 10 minutes"); }

            Card card = ChooseCard(now, lastState, lastGood, t, start);
            Size size = ScreenSize();
            if (card != null && (shown == null || card.Key != shown.Key || size != shownSize || (t - shownAt).TotalMinutes >= 15 || BackgroundChanged()))
            {
                if (Draw(card, size)) { shown = card; shownAt = t; shownSize = size; }
            }

            // every 2 minutes; every 20 seconds while waiting for the first answer after signing in or waking up
            int wait = (lastGood < start && (t - start).TotalMinutes < 5) ? 20 : 120;
            DateTime due = DateTime.UtcNow.AddSeconds(wait), tick = DateTime.UtcNow;
            while (DateTime.UtcNow < due)
            {
                Thread.Sleep(10000);
                double away = (DateTime.UtcNow - tick).TotalMinutes;
                tick = DateTime.UtcNow;
                if (away >= 2)
                {
                    // the laptop was asleep: check straight away, giving the network a moment before saying it can't.
                    // Half an hour or more away counts as sitting down again, so a shut lock opens the app again.
                    start = DateTime.Now;
                    if (away >= 30) appDone = false;
                    Log("awake again after about " + (int)Math.Round(away) + " minutes");
                    break;
                }
                if (shown != null && (BackgroundChanged() || ScreenSize() != shownSize))
                {
                    // she picked a new background, or the screen changed: put the card back on straight away
                    Size s2 = ScreenSize();
                    if (Draw(shown, s2)) { shownAt = DateTime.Now; shownSize = s2; }
                }
            }
        }
    }

    static Card ChooseCard(Lock now, Lock last, DateTime lastGood, DateTime t, DateTime start)
    {
        if (now != Lock.Unknown) return StateCard(now, t, t);
        // no answer this time: keep showing a recent answer, and only say so after a while
        if (last != Lock.Unknown && (t - lastGood).TotalMinutes < 15) return StateCard(last, lastGood, t);
        if ((t - start).TotalMinutes < 3) return null;   // just signed in: give the network a moment
        return new Card("unknown", Grey, IconUnknown, "Can't check the lock right now",
            "Is the internet on? This card tries again every couple of minutes.",
            lastGood == DateTime.MinValue ? "Not checked yet" : "Last checked " + Stamp(lastGood));
    }

    static Card StateCard(Lock l, DateTime checkedAt, DateTime today)
    {
        string small = "Checked " + Stamp(checkedAt);
        if (l == Lock.Locked && FullLock)
            return new Card("locked", Red, IconLocked, "The internet is locked",
                "Finish a session in Briar's Learning and reach " + Goal + " XP today to open it.", small);
        if (l == Lock.Locked)
            return new Card("locked", Red, IconLocked, "YouTube and Roblox are locked",
                "Finish a session in Briar's Learning and reach " + Goal + " XP today to open them.", small);
        string free = FreeReason(today);
        if (free == "Weekend")
            return new Card("weekend", Green, IconOpen, "It's the weekend", "Everything is open all day.", small);
        if (free != null)
            return new Card("holiday", Green, IconOpen, free, "Everything is open all day.", small);
        return new Card("done", Green, IconOpen, "Done for today", "Everything is open for the rest of today. Nice work.", small);
    }

    static string FreeReason(DateTime d)
    {
        string name;
        if (FreeDays.TryGetValue(d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), out name)) return name;
        if (d.DayOfWeek == DayOfWeek.Saturday || d.DayOfWeek == DayOfWeek.Sunday) return "Weekend";
        return null;
    }

    static string Stamp(DateTime t)   // Thu 10 Dec, 3:40pm
    {
        int h = t.Hour % 12;
        if (h == 0) h = 12;
        return t.ToString("ddd d MMM", CultureInfo.InvariantCulture) + ", " + h + ":" + t.Minute.ToString("00") + (t.Hour < 12 ? "am" : "pm");
    }

    // ---------- asking her filter ----------

    static Lock CheckLock(string doh)
    {
        Lock a = CheckName(doh, "www.youtube.com");
        if (a == Lock.Locked)
        {
            // the full lock blocks every site off the allowlist, example.com included (a name Dad has no reason to allowlist,
            // unlike Google); YouTube and Roblox only leaves it open. No answer: keep the last word.
            Lock g = CheckName(doh, "www.example.com");
            if (g != Lock.Unknown) FullLock = g == Lock.Locked;
            return a;
        }
        if (a != Lock.Open) return a;   // no answer
        Lock r = CheckName(doh, "www.roblox.com");
        if (r == Lock.Locked) FullLock = false;   // YouTube open but Roblox blocked: not the full lock
        return r;
    }

    static Lock CheckName(string doh, string name)
    {
        try
        {
            List<string> ips = doh != null ? DohA(doh, name) : SystemA(name);
            if (ips.Count == 0) return Lock.Unknown;
            foreach (string ip in ips) if (ip != "0.0.0.0") return Lock.Open;
            return Lock.Locked;   // NextDNS answers 0.0.0.0 for a blocked name
        }
        catch (Exception e)
        {
            LogOnce("could not check " + name + ": " + e.Message);
            return Lock.Unknown;
        }
    }

    // DNS over HTTPS straight to her profile, so the answer is the lock's own and the log names the device StatusCard
    static List<string> DohA(string baseUrl, string name)
    {
        List<byte> q = new List<byte> { 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0 };
        foreach (string label in name.Split('.')) { q.Add((byte)label.Length); q.AddRange(Encoding.ASCII.GetBytes(label)); }
        q.AddRange(new byte[] { 0, 0, 1, 0, 1 });
        string b64 = Convert.ToBase64String(q.ToArray()).TrimEnd('=').Replace('+', '-').Replace('/', '_');
        HttpWebRequest req = (HttpWebRequest)WebRequest.Create(baseUrl + "?dns=" + b64);
        req.Accept = "application/dns-message";
        req.UserAgent = "BriarsStatusCard/1.0";
        req.Timeout = 15000;
        req.ReadWriteTimeout = 15000;
        req.CachePolicy = new System.Net.Cache.RequestCachePolicy(System.Net.Cache.RequestCacheLevel.NoCacheNoStore);
        using (HttpWebResponse res = (HttpWebResponse)req.GetResponse())
        using (Stream s = res.GetResponseStream())
        using (MemoryStream ms = new MemoryStream())
        {
            s.CopyTo(ms);
            return ParseA(ms.ToArray());
        }
    }

    static List<string> ParseA(byte[] d)
    {
        List<string> ips = new List<string>();
        if (d.Length < 12) return ips;
        int qd = (d[4] << 8) | d[5], an = (d[6] << 8) | d[7], i = 12;
        for (int k = 0; k < qd; k++) i = SkipName(d, i) + 4;
        for (int k = 0; k < an; k++)
        {
            i = SkipName(d, i);
            if (i + 10 > d.Length) break;
            int type = (d[i] << 8) | d[i + 1], len = (d[i + 8] << 8) | d[i + 9];
            i += 10;
            if (type == 1 && len == 4 && i + 4 <= d.Length) ips.Add(d[i] + "." + d[i + 1] + "." + d[i + 2] + "." + d[i + 3]);
            i += len;
        }
        return ips;
    }

    static int SkipName(byte[] d, int i)
    {
        while (i < d.Length)
        {
            int l = d[i];
            if (l == 0) return i + 1;
            if ((l & 0xC0) == 0xC0) return i + 2;
            i += l + 1;
        }
        return i;
    }

    static List<string> SystemA(string name)
    {
        List<string> ips = new List<string>();
        foreach (IPAddress a in Dns.GetHostAddresses(name))
            if (a.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork) ips.Add(a.ToString());
        return ips;
    }

    // Her profile is in the Chrome policy Andrew set (DnsOverHttpsTemplates), or failing that in Windows' own DNS settings.
    static readonly Regex NextDnsId = new Regex(@"dns\.nextdns\.io/([0-9A-Za-z]+)", RegexOptions.IgnoreCase);

    static string FindDoh()
    {
        string id = null;
        try
        {
            foreach (RegistryHive hive in new RegistryHive[] { RegistryHive.LocalMachine, RegistryHive.CurrentUser })   // Chrome policy for the laptop, then for her account
                using (RegistryKey hk = RegistryKey.OpenBaseKey(hive, RegistryView.Registry64))
                using (RegistryKey k = hk.OpenSubKey(@"SOFTWARE\Policies\Google\Chrome"))
                    if (id == null && k != null) id = IdFrom(k.GetValue("DnsOverHttpsTemplates"));
            if (id == null)
                using (RegistryKey hk = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64))
                    id = ScanForId(hk, @"SYSTEM\CurrentControlSet\Services\Dnscache", 0);
        }
        catch (Exception e) { Log("could not read the DNS settings: " + e.Message); }
        return id == null ? null : "https://dns.nextdns.io/" + id + "/StatusCard";
    }

    static string IdFrom(object value)
    {
        string s = value as string;
        string[] many = value as string[];
        if (many != null) s = string.Join(" ", many);
        if (string.IsNullOrEmpty(s)) return null;
        Match m = NextDnsId.Match(s);
        return m.Success ? m.Groups[1].Value : null;
    }

    static string ScanForId(RegistryKey root, string path, int depth)
    {
        if (depth > 7) return null;
        try
        {
            using (RegistryKey k = root.OpenSubKey(path))
            {
                if (k == null) return null;
                foreach (string v in k.GetValueNames())
                {
                    string id = IdFrom(k.GetValue(v));
                    if (id != null) return id;
                }
                foreach (string sub in k.GetSubKeyNames())
                {
                    string id = ScanForId(root, path + "\\" + sub, depth + 1);
                    if (id != null) return id;
                }
            }
        }
        catch { }
        return null;
    }

    // ---------- opening the app at sign-in ----------

    static void OpenApp()
    {
        string lnk = FindShortcut();
        if (lnk == null) { Log("locked at sign-in, but there is no Briar's Learning shortcut to open"); return; }
        try
        {
            ProcessStartInfo psi = new ProcessStartInfo(lnk);
            psi.UseShellExecute = true;
            Process.Start(psi);
            Log("locked at sign-in, so opened " + Path.GetFileName(lnk));
        }
        catch (Exception e) { Log("could not open Briar's Learning: " + e.Message); }
    }

    // the desktop icon first: it is the copy that holds her link
    static string FindShortcut()
    {
        string programs = Environment.GetFolderPath(Environment.SpecialFolder.Programs);
        string[] dirs = { Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Path.Combine(programs, "Chrome Apps"), programs };
        foreach (string dir in dirs)
        {
            if (string.IsNullOrEmpty(dir) || !Directory.Exists(dir)) continue;
            string[] links = Directory.GetFiles(dir, "*.lnk");
            foreach (bool exact in new bool[] { true, false })
                foreach (string f in links)
                {
                    string n = Path.GetFileNameWithoutExtension(f);
                    if (exact ? string.Equals(n, "Briar's Learning", StringComparison.OrdinalIgnoreCase)
                              : n.IndexOf("Briar", StringComparison.OrdinalIgnoreCase) >= 0 && n.IndexOf("Learning", StringComparison.OrdinalIgnoreCase) >= 0)
                        return f;
                }
            }
        return null;
    }

    // ---------- the background ----------

    static string CurrentWallpaper() { return Convert.ToString(Registry.GetValue(DesktopKey, "WallPaper", "")) ?? ""; }

    static bool IsOurs(string path)
    {
        return !string.IsNullOrEmpty(path) && Dir != null && path.StartsWith(Dir + "\\", StringComparison.OrdinalIgnoreCase);
    }

    static bool BackgroundChanged() { return !IsOurs(CurrentWallpaper()); }

    static Size ScreenSize()
    {
        int w = GetSystemMetrics(0), h = GetSystemMetrics(1);   // the main screen, in real pixels
        return w > 0 && h > 0 ? new Size(w, h) : new Size(1920, 1080);
    }

    static bool Draw(Card card, Size size)
    {
        try
        {
            CaptureBackgroundIfNew();
            string name = Get("Next") == "2" ? "card-2.jpg" : "card-1.jpg";   // a new name each time, so Windows reloads it
            string path = Path.Combine(Dir, name);
            using (Bitmap bmp = Render(card, size, GetBase(size), BaseColour()))
                SaveJpeg(bmp, path, 92L);
            Registry.SetValue(DesktopKey, "WallpaperStyle", "10");   // Fill
            Registry.SetValue(DesktopKey, "TileWallpaper", "0");
            if (!SystemParametersInfo(SPI_SETDESKWALLPAPER, 0, path, SPIF_UPDATEINIFILE | SPIF_SENDCHANGE))
            {
                LogOnce("Windows did not take the new background (error " + Marshal.GetLastWin32Error() + ")");
                return false;
            }
            Set("Next", name == "card-1.jpg" ? "2" : "1");
            SaveSettings();
            if (card.Key != lastDrawnKey) { Log("card: " + card.Head); lastDrawnKey = card.Key; }
            return true;
        }
        catch (Exception e)
        {
            LogOnce("could not draw the card: " + e.Message);
            return false;
        }
    }

    // Whatever background she has chosen is kept as a copy to draw on, and remembered so /remove can put it back.
    static void CaptureBackgroundIfNew()
    {
        string cur = CurrentWallpaper();
        if (IsOurs(cur)) return;
        Set("OrigWallPaper", cur);
        Set("OrigStyle", Convert.ToString(Registry.GetValue(DesktopKey, "WallpaperStyle", "")));
        Set("OrigTile", Convert.ToString(Registry.GetValue(DesktopKey, "TileWallpaper", "")));
        string transcoded = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), @"Microsoft\Windows\Themes\TranscodedWallpaper");
        string src = null;
        if (cur.Length > 0 && File.Exists(cur) && CanRead(cur)) src = cur;
        else if (cur.Length > 0 && File.Exists(transcoded) && CanRead(transcoded)) src = transcoded;   // Spotlight or a picture Windows keeps elsewhere
        if (src != null)
        {
            string ext = Path.GetExtension(src);
            if (string.IsNullOrEmpty(ext) || ext.Length > 5) ext = ".jpg";
            string copy = Path.Combine(Dir, "base" + ext.ToLowerInvariant());
            foreach (string old in Directory.GetFiles(Dir, "base.*"))
                if (!string.Equals(old, copy, StringComparison.OrdinalIgnoreCase)) File.Delete(old);
            File.Copy(src, copy, true);
            Set("Base", copy); Set("BaseColour", "");
            Log("background to draw on: " + (src == cur ? "her picture" : "her background as Windows shows it"));
        }
        else
        {
            string colour = Convert.ToString(Registry.GetValue(@"HKEY_CURRENT_USER\Control Panel\Colors", "Background", "0 0 0"));
            Set("Base", ""); Set("BaseColour", string.IsNullOrEmpty(colour) ? "0 0 0" : colour);
            Log("background to draw on: her solid colour");
        }
        baseCacheKey = null;
        SaveSettings();
    }

    static bool CanRead(string file)
    {
        try
        {
            using (FileStream fs = File.OpenRead(file))
            using (Image img = Image.FromStream(fs)) return img.Width > 0;
        }
        catch { return false; }
    }

    static string DefaultPicture()
    {
        string p = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), @"Web\Wallpaper\Windows\img0.jpg");
        return File.Exists(p) ? p : null;
    }

    static Color BaseColour()
    {
        string[] p = (Get("BaseColour") ?? "").Split(new char[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
        int r, g, b;
        if (p.Length == 3 && int.TryParse(p[0], out r) && int.TryParse(p[1], out g) && int.TryParse(p[2], out b))
            return Color.FromArgb(Math.Min(255, r), Math.Min(255, g), Math.Min(255, b));
        return Color.Black;
    }

    // her picture, scaled to cover the screen the way Windows' Fill does; null for a solid colour
    static Bitmap GetBase(Size size)
    {
        string file = Get("Base");
        if (string.IsNullOrEmpty(file) || !File.Exists(file)) file = Has("BaseColour") ? null : DefaultPicture();
        if (file == null) return null;
        string key = file + "|" + File.GetLastWriteTimeUtc(file).Ticks + "|" + size.Width + "x" + size.Height;
        if (baseCache != null && key == baseCacheKey) return baseCache;
        if (baseCache != null) { baseCache.Dispose(); baseCache = null; }
        using (FileStream fs = File.OpenRead(file))
        using (Image img = Image.FromStream(fs))
        {
            Orient(img);
            Bitmap b = new Bitmap(size.Width, size.Height, PixelFormat.Format24bppRgb);
            using (Graphics g = Graphics.FromImage(b))
            {
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                float scale = Math.Max((float)size.Width / img.Width, (float)size.Height / img.Height);
                float w = img.Width * scale, h = img.Height * scale;
                g.DrawImage(img, (size.Width - w) / 2f, (size.Height - h) / 2f, w, h);
            }
            baseCache = b;
            baseCacheKey = key;
        }
        return baseCache;
    }

    static void Orient(Image img)   // phone photos carry their turn in the file, as Windows shows them
    {
        if (Array.IndexOf(img.PropertyIdList, 0x0112) < 0) return;
        int o = BitConverter.ToUInt16(img.GetPropertyItem(0x0112).Value, 0);
        RotateFlipType r = o == 2 ? RotateFlipType.RotateNoneFlipX : o == 3 ? RotateFlipType.Rotate180FlipNone :
            o == 4 ? RotateFlipType.Rotate180FlipX : o == 5 ? RotateFlipType.Rotate90FlipX : o == 6 ? RotateFlipType.Rotate90FlipNone :
            o == 7 ? RotateFlipType.Rotate270FlipX : o == 8 ? RotateFlipType.Rotate270FlipNone : RotateFlipType.RotateNoneFlipNone;
        if (r != RotateFlipType.RotateNoneFlipNone) img.RotateFlip(r);
    }

    static Bitmap Render(Card card, Size size, Bitmap baseBmp, Color colour)
    {
        Bitmap bmp = new Bitmap(size.Width, size.Height, PixelFormat.Format24bppRgb);
        using (Graphics g = Graphics.FromImage(bmp))
        {
            if (baseBmp != null) g.DrawImage(baseBmp, new Rectangle(0, 0, size.Width, size.Height));
            else g.Clear(colour);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
            DrawCard(g, card, size);
        }
        return bmp;
    }

    static void DrawCard(Graphics g, Card c, Size s)
    {
        float W = s.Width, H = s.Height;
        float u = Math.Min(H, W * 9f / 16f);   // sizes follow the screen, kept sensible on very wide or tall ones
        float cardW = Math.Min(W * 0.42f, u * 0.70f);
        float pad = u * 0.026f, icon = u * 0.060f, radius = u * 0.018f;
        float x = W - cardW - Math.Max(W * 0.03f, u * 0.045f), y = u * 0.07f;
        string iconName = IconFont();
        float tx = x + pad + (iconName != null ? icon + pad * 0.8f : 0f);
        float tw = x + cardW - pad - tx;
        using (Font head = new Font("Segoe UI", u * 0.034f, FontStyle.Bold, GraphicsUnit.Pixel))
        using (Font body = new Font("Segoe UI", u * 0.0235f, FontStyle.Regular, GraphicsUnit.Pixel))
        using (Font small = new Font("Segoe UI", u * 0.0170f, FontStyle.Regular, GraphicsUnit.Pixel))
        using (StringFormat wrap = new StringFormat())
        {
            SizeF hs = g.MeasureString(c.Head, head, new SizeF(tw, 10000f), wrap);
            SizeF bs = g.MeasureString(c.Body, body, new SizeF(tw, 10000f), wrap);
            SizeF ss = g.MeasureString(c.Small, small, new SizeF(tw, 10000f), wrap);
            float h = pad + hs.Height + pad * 0.2f + bs.Height + pad * 0.55f + ss.Height + pad;
            if (h < icon + pad * 2) h = icon + pad * 2;
            for (int i = 1; i <= 6; i++)   // a soft shadow, so the card stands off any picture
                using (GraphicsPath sp = Round(x - i * u * 0.0012f, y + u * 0.006f - i * u * 0.0006f, cardW + i * u * 0.0024f, h + i * u * 0.0024f, radius + i * u * 0.0012f))
                using (SolidBrush sb = new SolidBrush(Color.FromArgb(12, 0, 0, 0)))
                    g.FillPath(sb, sp);
            using (GraphicsPath p = Round(x, y, cardW, h, radius))
            using (SolidBrush fill = new SolidBrush(c.Colour))
                g.FillPath(fill, p);
            if (iconName != null)
                using (Font f = new Font(iconName, icon * 0.75f, FontStyle.Regular, GraphicsUnit.Pixel))
                using (StringFormat mid = new StringFormat())
                {
                    mid.Alignment = StringAlignment.Center;
                    mid.LineAlignment = StringAlignment.Center;
                    g.DrawString(c.Icon, f, Brushes.White, new RectangleF(x + pad, y + pad, icon, icon), mid);
                }
            float ty = y + pad;
            g.DrawString(c.Head, head, Brushes.White, new RectangleF(tx, ty, tw, hs.Height + 2f), wrap);
            ty += hs.Height + pad * 0.2f;
            using (SolidBrush bodyBrush = new SolidBrush(Color.FromArgb(250, 255, 255, 255)))
                g.DrawString(c.Body, body, bodyBrush, new RectangleF(tx, ty, tw, bs.Height + 2f), wrap);
            ty += bs.Height + pad * 0.55f;
            using (SolidBrush smallBrush = new SolidBrush(Color.FromArgb(205, 255, 255, 255)))
                g.DrawString(c.Small, small, smallBrush, new RectangleF(tx, ty, tw, ss.Height + 2f), wrap);
        }
    }

    static GraphicsPath Round(float x, float y, float w, float h, float r)
    {
        GraphicsPath p = new GraphicsPath();
        float d = r * 2;
        p.AddArc(x, y, d, d, 180, 90);
        p.AddArc(x + w - d, y, d, d, 270, 90);
        p.AddArc(x + w - d, y + h - d, d, d, 0, 90);
        p.AddArc(x, y + h - d, d, d, 90, 90);
        p.CloseFigure();
        return p;
    }

    static string IconFont()
    {
        if (iconFontChecked) return iconFont;
        iconFontChecked = true;
        foreach (string n in new string[] { "Segoe Fluent Icons", "Segoe MDL2 Assets" })
            using (Font f = new Font(n, 12f))
                if (string.Equals(f.Name, n, StringComparison.OrdinalIgnoreCase)) { iconFont = n; break; }
        return iconFont;
    }

    static void SaveJpeg(Bitmap b, string path, long quality)
    {
        ImageCodecInfo jpeg = null;
        foreach (ImageCodecInfo codec in ImageCodecInfo.GetImageEncoders()) if (codec.MimeType == "image/jpeg") jpeg = codec;
        string tmp = path + ".tmp";
        using (EncoderParameters p = new EncoderParameters(1))
        {
            p.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, quality);
            b.Save(tmp, jpeg, p);
        }
        if (File.Exists(path)) File.Delete(path);
        File.Move(tmp, path);
    }

    // ---------- taking it off ----------

    static void Remove()
    {
        string cur = CurrentWallpaper();
        if (!IsOurs(cur)) { Log("remove: the card is not up, so her background is left as it is"); return; }
        string orig = Get("OrigWallPaper"), target;
        if (orig == null) target = DefaultPicture() ?? "";
        else if (orig.Length == 0) target = "";   // she had a solid colour
        else if (!IsOurs(orig) && File.Exists(orig)) target = orig;
        else
        {
            string b = Get("Base");
            if (!string.IsNullOrEmpty(b) && File.Exists(b))
            {
                // kept outside the StatusCard folder, which the remover deletes
                target = Path.Combine(Path.GetDirectoryName(Dir), "background-before-status-card" + Path.GetExtension(b));
                File.Copy(b, target, true);
            }
            else target = DefaultPicture() ?? "";
        }
        string style = Get("OrigStyle"), tile = Get("OrigTile");
        if (!string.IsNullOrEmpty(style)) Registry.SetValue(DesktopKey, "WallpaperStyle", style);
        if (!string.IsNullOrEmpty(tile)) Registry.SetValue(DesktopKey, "TileWallpaper", tile);
        SystemParametersInfo(SPI_SETDESKWALLPAPER, 0, target, SPIF_UPDATEINIFILE | SPIF_SENDCHANGE);
        Log("removed: her own background is back");
    }

    // ---------- trying it out (changes nothing) ----------

    static int Preview(string[] args)
    {
        string outDir = args.Length > 1 ? args[1] : ".";
        Directory.CreateDirectory(outDir);
        Dir = Path.GetFullPath(outDir);
        LogPath = Path.Combine(Dir, "preview-log.txt");
        string doh = Arg(args, "/doh"), basePath = Arg(args, "/base"), sizeArg = Arg(args, "/size");
        Size size = ScreenSize();
        if (sizeArg != null)
        {
            string[] p = sizeArg.ToLowerInvariant().Split('x');
            size = new Size(int.Parse(p[0]), int.Parse(p[1]));
        }
        if (basePath == null) basePath = DefaultPicture();
        if (basePath != null) Set("Base", basePath); else Set("BaseColour", "32 34 40");
        StringBuilder report = new StringBuilder();
        DateTime t = DateTime.Now;
        List<KeyValuePair<string, Card>> cards = new List<KeyValuePair<string, Card>>();
        cards.Add(new KeyValuePair<string, Card>("locked", StateCard(Lock.Locked, t, new DateTime(2026, 12, 10))));
        FullLock = false;
        cards.Add(new KeyValuePair<string, Card>("locked-youtube", StateCard(Lock.Locked, t, new DateTime(2026, 12, 10))));
        FullLock = true;
        cards.Add(new KeyValuePair<string, Card>("done", StateCard(Lock.Open, t, new DateTime(2026, 12, 10))));
        cards.Add(new KeyValuePair<string, Card>("weekend", StateCard(Lock.Open, t, new DateTime(2026, 12, 12))));
        cards.Add(new KeyValuePair<string, Card>("holiday", StateCard(Lock.Open, t, new DateTime(2027, 2, 8))));
        cards.Add(new KeyValuePair<string, Card>("unknown", ChooseCard(Lock.Unknown, Lock.Locked, t.AddMinutes(-40), t, t.AddHours(-1))));
        if (doh != null)
        {
            Lock live = CheckLock(doh);
            report.AppendLine("live check through the given profile: " + live);
            cards.Add(new KeyValuePair<string, Card>("live", live == Lock.Unknown
                ? ChooseCard(Lock.Unknown, Lock.Unknown, DateTime.MinValue, t, t.AddHours(-1)) : StateCard(live, t, t)));
        }
        foreach (KeyValuePair<string, Card> kv in cards)
            using (Bitmap b = Render(kv.Value, size, GetBase(size), BaseColour()))
                b.Save(Path.Combine(Dir, "card-" + kv.Key + ".png"), ImageFormat.Png);
        report.AppendLine("size: " + size.Width + "x" + size.Height);
        report.AppendLine("goal: " + Goal + " XP; free days known: " + FreeDays.Count);
        report.AppendLine("icon font: " + (IconFont() ?? "none"));
        report.AppendLine("NextDNS setting on this PC: " + (FindDoh() != null ? "found" : "not found"));
        string lnk = FindShortcut();
        report.AppendLine("Briar's Learning shortcut on this PC: " + (lnk != null ? Path.GetFileName(lnk) : "none"));
        string cur = CurrentWallpaper();
        report.AppendLine("this PC's background: " + (cur.Length == 0 ? "a solid colour" : File.Exists(cur) ? "a picture file" : "a picture Windows keeps elsewhere"));
        File.WriteAllText(Path.Combine(Dir, "preview.txt"), report.ToString());
        return 0;
    }

    static string Arg(string[] args, string name)
    {
        for (int i = 0; i < args.Length - 1; i++)
            if (string.Equals(args[i], name, StringComparison.OrdinalIgnoreCase)) return args[i + 1];
        return null;
    }

    // ---------- settings and log ----------

    static void LoadSettings()
    {
        Settings.Clear();
        try
        {
            if (SettingsPath == null || !File.Exists(SettingsPath)) return;
            foreach (string line in File.ReadAllLines(SettingsPath))
            {
                int i = line.IndexOf('=');
                if (i > 0) Settings[line.Substring(0, i)] = line.Substring(i + 1);
            }
        }
        catch { }
    }

    static void SaveSettings()
    {
        if (SettingsPath == null) return;
        try
        {
            StringBuilder sb = new StringBuilder();
            foreach (KeyValuePair<string, string> kv in Settings) sb.Append(kv.Key).Append('=').Append(kv.Value).Append("\r\n");
            File.WriteAllText(SettingsPath, sb.ToString());
        }
        catch { }
    }

    static string Get(string k) { string v; return Settings.TryGetValue(k, out v) ? v : null; }
    static bool Has(string k) { return !string.IsNullOrEmpty(Get(k)); }
    static void Set(string k, string v) { Settings[k] = v ?? ""; }

    static DateTime ParseTime(string s)
    {
        DateTime t;
        return s != null && DateTime.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out t) ? t : DateTime.MinValue;
    }

    static Lock ParseLock(string s) { return s == "Locked" ? Lock.Locked : s == "Open" ? Lock.Open : Lock.Unknown; }

    static void LogOnce(string msg) { if (msg != lastLogged) Log(msg); }

    static void Log(string msg)
    {
        lastLogged = msg;
        if (LogPath == null) return;
        try
        {
            FileInfo fi = new FileInfo(LogPath);
            if (fi.Exists && fi.Length > 200000)
            {
                string[] lines = File.ReadAllLines(LogPath);
                string[] keep = new string[lines.Length / 2];
                Array.Copy(lines, lines.Length - keep.Length, keep, 0, keep.Length);
                File.WriteAllLines(LogPath, keep);
            }
            File.AppendAllText(LogPath, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture) + "  " + msg + Environment.NewLine);
        }
        catch { }
    }
}
