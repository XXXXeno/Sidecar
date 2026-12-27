using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Sidecar")]
[assembly: AssemblyProduct("Sidecar")]
[assembly: AssemblyDescription("Local 3D activity monitor for Claude Code")]

namespace Sidecar
{
    internal static class Desktop
    {
        private const string Home = "http://127.0.0.1:47831/";
        private const string StartupError =
            "Sidecar could not start its local monitor. Check that port 47831 is available and try again.";
        private const string CacheError =
            "Sidecar could not verify its files. Check your space and write access in %LOCALAPPDATA%\\Sidecar, or download a fresh copy of Sidecar.exe.";

        private static bool Running()
        {
            try
            {
                var request = (HttpWebRequest)WebRequest.Create(Home + "health");
                request.Proxy = null;
                request.AllowAutoRedirect = false;
                request.Timeout = request.ReadWriteTimeout = 1000;
                request.KeepAlive = false;
                using (var response = (HttpWebResponse)request.GetResponse())
                using (var body = new StreamReader(response.GetResponseStream()))
                {
                    if (response.StatusCode != HttpStatusCode.OK) return false;
                    var header = new char[32];
                    int count = body.ReadBlock(header, 0, header.Length);
                    return new string(header, 0, count) == "sidecar-office-v1";
                }
            }
            catch (WebException) { return false; }
            catch (IOException) { return false; }
        }

        private static Process StartReader(string folder, bool check)
        {
            var start = new ProcessStartInfo
            {
                FileName = Path.Combine(folder, "node.exe"),
                Arguments = "--no-global-search-paths windows/host.js" + (check ? " --self-test" : ""),
                WorkingDirectory = folder,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardInput = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            // Do not inherit command-line options or module search paths from a developer shell.
            foreach (string key in new[] { "NODE_OPTIONS", "NODE_PATH", "NODE_COMPILE_CACHE", "NODE_V8_COVERAGE" })
                start.EnvironmentVariables.Remove(key);
            var reader = Process.Start(start);
            reader.BeginOutputReadLine();
            reader.BeginErrorReadLine();
            return reader;
        }

        private static void ShowError(string message)
        {
            MessageBox.Show(message, "Sidecar", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }

        internal static bool Open(string view, bool browser)
        {
            string url = Home + view;
            if (!browser)
            {
                foreach (var where in new[] { Environment.SpecialFolder.ProgramFilesX86,
                                               Environment.SpecialFolder.ProgramFiles,
                                               Environment.SpecialFolder.LocalApplicationData })
                {
                    string edge = Path.Combine(Environment.GetFolderPath(where), @"Microsoft\Edge\Application\msedge.exe");
                    if (!File.Exists(edge)) continue;
                    try
                    {
                        using (Process.Start(new ProcessStartInfo(edge, "--app=" + url + " --window-size=1180,820")
                        {
                            WorkingDirectory = Path.GetDirectoryName(edge),
                            UseShellExecute = false
                        })) { }
                        return true;
                    }
                    catch (System.ComponentModel.Win32Exception) { }
                }
            }
            try
            {
                using (Process.Start(new ProcessStartInfo(url) { UseShellExecute = true })) { }
                return true;
            }
            catch (Exception)
            {
                ShowError("Open this address in your browser while Sidecar is running.\n\n" + url);
                return false;
            }
        }

        private static bool Has(string[] args, string option)
        {
            return Array.Exists(args, arg => String.Equals(arg, option, StringComparison.OrdinalIgnoreCase));
        }

        [STAThread]
        private static int Main(string[] args)
        {
            bool check = Has(args, "--self-test");
            string view = Has(args, "--phone") ? "#phone" : Has(args, "--demo") ? "#demo" : "";
            bool browser = Has(args, "--browser");
            string error = CacheError;
            Process reader = null;
            try
            {
                // Serialize only startup. Double-clicking again opens the requested view promptly.
                using (var startup = new Mutex(false, @"Local\Sidecar.Office.Startup"))
                {
                    bool acquired;
                    try { acquired = startup.WaitOne(60000); }
                    catch (AbandonedMutexException) { acquired = true; }
                    if (!acquired) throw new TimeoutException();
                    try
                    {
                        if (!check && Running()) return Open(view, browser) ? 0 : 1;
                        string folder = Package.Prepare();
                        error = StartupError;
                        reader = StartReader(folder, check);
                        if (check)
                        {
                            if (!reader.WaitForExit(30000)) return 2;
                            return reader.ExitCode;
                        }
                        var watch = Stopwatch.StartNew();
                        while (!reader.HasExited && watch.ElapsedMilliseconds < 45000)
                        {
                            if (Running()) break;
                            Thread.Sleep(125);
                        }
                        if (!Running()) throw new IOException(StartupError);
                        if (reader.HasExited) return Open(view, browser) ? 0 : 1;
                    }
                    finally { startup.ReleaseMutex(); }
                }

                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                using (var tray = new Tray(reader))
                {
                    Open(view, browser);
                    Application.Run(tray);
                }
                return 0;
            }
            catch (Exception)
            {
                if (!check) ShowError(error);
                return 1;
            }
            finally
            {
                if (reader != null)
                {
                    // Close only our own child's input pipe, never another running monitor.
                    using (reader)
                    {
                        try { reader.StandardInput.Close(); }
                        catch (IOException) { }
                        reader.WaitForExit(5000);
                    }
                }
            }
        }
    }

    internal sealed class Tray : ApplicationContext
    {
        private readonly NotifyIcon icon;
        private readonly Icon image;
        private readonly ContextMenuStrip menu;
        private readonly System.Windows.Forms.Timer timer;

        internal Tray(Process reader)
        {
            menu = new ContextMenuStrip();
            menu.Items.Add("Sidecar  " + Package.Version).Enabled = false;
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Open Sidecar", null, (s, e) => Desktop.Open("", false));
            menu.Items.Add("Connect iPhone...", null, (s, e) => Desktop.Open("#phone", false));
            menu.Items.Add("Try demo", null, (s, e) => Desktop.Open("#demo", false));
            menu.Items.Add("Open in browser", null, (s, e) => Desktop.Open("", true));
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Quit Sidecar", null, (s, e) => ExitThread());
            image = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            icon = new NotifyIcon
            {
                Icon = image,
                Text = "Sidecar " + Package.Version + " - Claude Code monitor",
                ContextMenuStrip = menu,
                Visible = true
            };
            icon.DoubleClick += (s, e) => Desktop.Open("", false);
            timer = new System.Windows.Forms.Timer { Interval = 1000 };
            timer.Tick += (s, e) =>
            {
                if (!reader.HasExited) return;
                timer.Stop();
                if (reader.ExitCode != 0)
                    MessageBox.Show("The local monitor stopped. Open Sidecar again to reconnect.", "Sidecar");
                ExitThread();
            };
            timer.Start();
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                timer.Dispose();
                icon.Visible = false;
                icon.Dispose();
                image.Dispose();
                menu.Dispose();
            }
            base.Dispose(disposing);
        }
    }
}
