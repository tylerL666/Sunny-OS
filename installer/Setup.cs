using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

internal static class Setup {
    static readonly Assembly Self = Assembly.GetExecutingAssembly();
    static readonly string Root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "SunnyOS", "Installed");
    static readonly string PowerShell = Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe");
    static string version;
    static string channel;
    static string hash;
    static byte[] Read(string name) {
        using (Stream input = Self.GetManifestResourceStream(name))
        using (MemoryStream output = new MemoryStream()) {
            if (input == null) throw new InvalidDataException("Missing installer resource: " + name);
            input.CopyTo(output); return output.ToArray();
        }
    }
    static Dictionary<string, object> Json(byte[] bytes) {
        return new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(bytes));
    }
    static string Hex(byte[] bytes) { return BitConverter.ToString(bytes).Replace("-", "").ToLowerInvariant(); }
    static void Authenticate() {
        var pub = Json(Read("publisher.json"));
        if ((string)pub["repo"] != "tylerL666/Sunny-OS") throw new InvalidDataException("Unexpected update publisher.");
        var manifest = Read("release.json");
        using (var rsa = new RSACryptoServiceProvider()) {
            rsa.PersistKeyInCsp = false;
            rsa.FromXmlString((string)pub["public"]);
            if (!rsa.VerifyData(manifest, "SHA256", Read("release.sig"))) throw new InvalidDataException("Release signature is invalid.");
        }
        var m = Json(manifest);
        version = (string)m["version"]; channel = (string)m["channel"]; hash = (string)m["sha256"];
        if (!Regex.IsMatch(version, @"^\d{1,5}\.\d{1,5}\.\d{1,5}$") ||
            (channel != "beta" && channel != "stable") || !Regex.IsMatch(hash, @"^[a-f0-9]{64}$"))
            throw new InvalidDataException("Invalid release information.");
        using (var zip = Self.GetManifestResourceStream("SunnyOS.zip"))
        using (var sha = SHA256.Create()) {
            if (zip == null || Hex(sha.ComputeHash(zip)) != hash) throw new InvalidDataException("Release archive checksum mismatch.");
        }
    }
    static void Extract(string target) {
        Directory.CreateDirectory(target);
        string prefix = Path.GetFullPath(target).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        long total = 0;
        using (var stream = Self.GetManifestResourceStream("SunnyOS.zip"))
        using (var archive = new ZipArchive(stream, ZipArchiveMode.Read)) {
            if (archive.Entries.Count > 8000) throw new InvalidDataException("Too many archive entries.");
            foreach (var e in archive.Entries) {
                string name = e.FullName.Replace('\\', '/');
                bool dir = name.EndsWith("/");
                name = name.TrimEnd('/');
                if (name.Length == 0 || name.StartsWith("/") || name.IndexOf(':') >= 0)
                    throw new InvalidDataException("Unsafe archive path.");
                foreach (string part in name.Split('/')) {
                    if (part.Length == 0 || part == "." || part == ".." || part.TrimEnd(' ', '.') != part ||
                        part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 ||
                        Regex.IsMatch(part, @"^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.|$)", RegexOptions.IgnoreCase))
                        throw new InvalidDataException("Unsafe archive path.");
                }
                string path = Path.GetFullPath(Path.Combine(target, name.Replace('/', Path.DirectorySeparatorChar)));
                if (!path.StartsWith(prefix, StringComparison.OrdinalIgnoreCase) || !names.Add(path))
                    throw new InvalidDataException("Conflicting archive path.");
                if (dir) { Directory.CreateDirectory(path); continue; }
                if (e.Length < 0 || e.Length > 1073741824L - total) throw new InvalidDataException("Archive is too large.");
                total += e.Length;
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                using (var input = e.Open())
                using (var output = new FileStream(path, FileMode.CreateNew, FileAccess.Write)) {
                    var buffer = new byte[65536]; long written = 0; int count;
                    while ((count = input.Read(buffer, 0, buffer.Length)) > 0) {
                        written += count;
                        if (written > e.Length) throw new InvalidDataException("Unexpected archive entry size.");
                        output.Write(buffer, 0, count);
                    }
                    if (written != e.Length) throw new InvalidDataException("Truncated archive entry.");
                }
            }
        }
        foreach (var file in new[] {"VERSION", "Launch SunnyOS.ps1", "web/index.html", "app/updates.py", "runtime/python.exe"})
            if (!File.Exists(Path.Combine(target, file))) throw new InvalidDataException("Missing installed file: " + file);
        if (File.ReadAllText(Path.Combine(target, "VERSION")).Trim() != version) throw new InvalidDataException("Archive version mismatch.");
        string settings = Path.Combine(target, ".sunny-updates");
        Directory.CreateDirectory(settings);
        File.WriteAllBytes(Path.Combine(settings, "publisher.json"), Read("publisher.json"));
    }
    static bool WebViewInstalled() {
        foreach (var hive in new[] {RegistryHive.LocalMachine, RegistryHive.CurrentUser})
            foreach (var view in new[] {RegistryView.Registry32, RegistryView.Registry64}) {
                using (var root = RegistryKey.OpenBaseKey(hive, view))
                using (var clients = root.OpenSubKey(@"SOFTWARE\Microsoft\EdgeUpdate\Clients")) {
                    if (clients == null) continue;
                    foreach (var id in clients.GetSubKeyNames())
                        using (var client = clients.OpenSubKey(id)) {
                            if (client == null) continue;
                            var name = Convert.ToString(client.GetValue("name"));
                            var pv = Convert.ToString(client.GetValue("pv"));
                            if ((id.Equals("{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}", StringComparison.OrdinalIgnoreCase) || name.IndexOf("WebView2", StringComparison.OrdinalIgnoreCase) >= 0) &&
                                !String.IsNullOrEmpty(pv) && pv != "0.0.0.0") return true;
                        }
                }
            }
        return false;
    }
    static void Requirements() {
        if (!Environment.Is64BitOperatingSystem) throw new Exception("SunnyOS requires 64-bit Windows.");
        if (!File.Exists(PowerShell) || !File.Exists(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), @"Microsoft.NET\Framework64\v4.0.30319\csc.exe")))
            throw new Exception("Windows PowerShell 5.1 and the .NET Framework compiler are required.");
        if (new DriveInfo(Path.GetPathRoot(Root)).AvailableFreeSpace < 1073741824L)
            throw new Exception("At least 1 GB of free space is required for installation.");
        if (Directory.Exists(Root) || File.Exists(Root)) throw new Exception("SunnyOS is already installed here. Open SunnyOS and use its Update Center. Setup will not overwrite it.");
        if (Process.GetProcessesByName("Sunny-Browser").Length > 0) throw new Exception("Close SunnyOS before installing. Your current installation will not be modified.");
    }
    static string Arguments(string target, bool build) {
        return "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \"" + Path.Combine(target, "Launch SunnyOS.ps1") + "\"" + (build ? " -BuildOnly" : "");
    }
    static void Shortcut(string folder) {
        Directory.CreateDirectory(folder);
        string link = Path.Combine(folder, "SunnyOS.lnk");
        if (File.Exists(link)) return;
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic shortcut = shell.CreateShortcut(link);
        shortcut.TargetPath = PowerShell;
        shortcut.Arguments = Arguments(Root, false);
        shortcut.WorkingDirectory = Root;
        shortcut.IconLocation = Path.Combine(Root, "source", "Sunny.ico");
        shortcut.Description = "SunnyOS";
        shortcut.Save();
    }
    static string Install(bool desktop, bool allowRuntime) {
        Requirements();
        string parent = Path.GetDirectoryName(Root);
        Directory.CreateDirectory(parent);
        string stage = Path.Combine(parent, "setup-" + Guid.NewGuid().ToString("N"));
        try {
            Authenticate();
            Extract(stage);
            if (!WebViewInstalled()) {
                if (!allowRuntime) throw new Exception("WebView2 is required. Please retry and allow its installation.");
                var command = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \"" + Path.Combine(stage,"app","install-webview.ps1") + "\"";
                using (var dependency = Process.Start(new ProcessStartInfo(PowerShell,command) {
                    WorkingDirectory=stage,UseShellExecute=false,CreateNoWindow=true
                })) {
                    if (dependency==null) throw new Exception("Could not start WebView2 setup.");
                    dependency.WaitForExit();
                    if (dependency.ExitCode!=0 || !WebViewInstalled()) throw new Exception("WebView2 setup failed. Install the official Microsoft Evergreen Runtime and try again.");
                }
            }
            File.Copy(Path.Combine(stage,"app","uninstall.ps1"),Path.Combine(stage,"Uninstall SunnyOS.ps1"));
            File.WriteAllText(Path.Combine(stage,".sunny-setup"),"SunnyOS-Setup-v1");
            using (var p = Process.Start(new ProcessStartInfo(PowerShell, Arguments(stage, true)) {
                WorkingDirectory = stage, UseShellExecute = false, CreateNoWindow = true
            })) {
                if (p == null) throw new Exception("Could not start the application compiler.");
                if (!p.WaitForExit(180000)) { p.Kill(); p.WaitForExit(); throw new Exception("Application compilation timed out."); }
                if (p.ExitCode != 0 || !File.Exists(Path.Combine(stage, "Sunny-Browser.exe"))) throw new Exception("Application compilation failed.");
            }
            Directory.Move(stage, Root);
        } finally { if (Directory.Exists(stage)) Directory.Delete(stage, true); }
        try {
            using (var key=Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\SunnyOS")) {
                key.SetValue("DisplayName","SunnyOS");
                key.SetValue("DisplayVersion",version);
                key.SetValue("Publisher","SunnyOS");
                key.SetValue("InstallLocation",Root);
                key.SetValue("DisplayIcon",Path.Combine(Root,"source","Sunny.ico"));
                key.SetValue("UninstallString","\""+PowerShell+"\" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \""+Path.Combine(Root,"Uninstall SunnyOS.ps1")+"\"");
                key.SetValue("NoModify",1,RegistryValueKind.DWord);
                key.SetValue("NoRepair",1,RegistryValueKind.DWord);
            }
            Shortcut(Environment.GetFolderPath(Environment.SpecialFolder.Programs));
            if (desktop) Shortcut(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory));
        } catch (Exception ex) { return "Installed. Windows registration or shortcut creation failed: " + ex.Message + "\nOpen the installation folder to launch SunnyOS."; }
        return "Installed successfully. SunnyOS is ready.";
    }
    [STAThread]
    static int Main(string[] args) {
        if (args.Length == 1 && args[0] == "--verify") {
            string stage = Path.Combine(Path.GetTempPath(), "SunnyOS-verify-" + Guid.NewGuid().ToString("N"));
            try { Authenticate(); Extract(stage); return 0; }
            catch (Exception ex) { Console.Error.WriteLine(ex); return 1; }
            finally { if (Directory.Exists(stage)) Directory.Delete(stage, true); }
        }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try { var m = Json(Read("release.json")); version = (string)m["version"]; channel = (string)m["channel"]; }
        catch { MessageBox.Show("Installer is damaged.", "SunnyOS"); return 1; }
        var form = new Form { Text = "SunnyOS Setup", ClientSize = new Size(620, 340),
            FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, StartPosition = FormStartPosition.CenterScreen,
            BackColor = Color.FromArgb(22, 28, 40), ForeColor = Color.White, Font = new Font("Segoe UI", 10) };
        var title = new Label { Text = "SunnyOS", Font = new Font("Segoe UI", 30, FontStyle.Bold), AutoSize = true, Location = new Point(28, 24) };
        var subtitle = new Label { Text = "Version " + version + "  /  " + channel, AutoSize = true, ForeColor = Color.LightSkyBlue, Location = new Point(33, 88) };
        var info = new Label { Text = "Install for your Windows account.\nExisting installations, games, mods and saves will not be changed.", Location = new Point(32, 124), Size = new Size(556, 48) };
        var desktop = new CheckBox { Text = "Create a desktop shortcut", Checked = true, AutoSize = true, Location = new Point(32, 180) };
        var status = new Label { Text = Root, Location = new Point(32, 216), Size = new Size(556, 60), ForeColor = Color.Gainsboro };
        var install = new Button { Text = "Install SunnyOS", Location = new Point(405, 282), Size = new Size(182, 42), FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(100, 178, 218), ForeColor = Color.FromArgb(15, 25, 36) };
        var busy = false; var done = false;
        form.FormClosing += delegate(object sender, FormClosingEventArgs e) { if (busy) e.Cancel = true; };
        install.Click += async delegate {
            if (done) {
                try { Process.Start(new ProcessStartInfo(PowerShell, Arguments(Root, false)) { WorkingDirectory = Root, UseShellExecute = false, CreateNoWindow = true }); form.Close(); }
                catch (Exception ex) { status.Text = ex.Message; }
                return;
            }
            bool makeDesktop = desktop.Checked;
            bool allowRuntime = false;
            try {
                Requirements();
                if (!WebViewInstalled()) {
                    allowRuntime=MessageBox.Show(form,"SunnyOS requires Microsoft Edge WebView2 Runtime. Download and install the Microsoft-signed runtime now?","SunnyOS Setup",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes;
                    if(!allowRuntime)return;
                }
            }catch(Exception ex){status.Text=ex.Message;return;}
            busy = true; install.Enabled = false; desktop.Enabled = false; status.Text = "Verifying and installing SunnyOS. Please wait...";
            try { status.Text = await Task.Run(() => Install(makeDesktop,allowRuntime)); done = true; install.Text = "Open SunnyOS"; }
            catch (Exception ex) { status.Text = ex.Message; }
            finally { busy = false; install.Enabled = true; desktop.Enabled = !done; }
        };
        form.Controls.AddRange(new Control[] {title, subtitle, info, desktop, status, install});
        Application.Run(form); return 0;
    }
}
