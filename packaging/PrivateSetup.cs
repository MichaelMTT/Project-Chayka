using System;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Reflection;
using System.Windows.Forms;

class PrivateSetup {
    const string Name = "Project Chayka", Art = "Chayka Assets";
    static string Hash(Stream data) {
        using(var sha = SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(data)).Replace("-", "").ToLowerInvariant();
    }

    // Never follow a junction into another installation or an external library.
    static void Check(string path) {
        if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
            throw new IOException("Linked folder or file: " + path);
    }
    static void Ensure(string path) {
        var parent = Path.GetDirectoryName(path);
        if (!String.IsNullOrEmpty(parent)) Ensure(parent);
        Directory.CreateDirectory(path);
        Check(path);
    }

    static bool Matches(string dir, ZipArchive zip) {
        Check(dir);
        foreach(var entry in zip.Entries) {
            if (entry.Name.Length == 0) continue;
            string file = Target(dir, entry.FullName);
            for (string p = Path.GetDirectoryName(file); p != dir; p = Path.GetDirectoryName(p)) {
                if (!Directory.Exists(p)) return false;
                Check(p);
            }
            if (!File.Exists(file)) return false;
            Check(file);
            using(var a = File.OpenRead(file))
            using(var b = entry.Open())
                if (a.Length != entry.Length || Hash(a) != Hash(b)) return false;
        }
        return true;
    }
    static string Target(string dir, string name) {
        string file = Path.GetFullPath(Path.Combine(dir, name));
        if (name.Contains(":") || !file.StartsWith(dir + "\\", StringComparison.OrdinalIgnoreCase))
            throw new IOException("Invalid package path");
        return file;
    }
    static string Install(string root, bool art, Label status) {
        string digest = art ? Payload.Art : Payload.Game;
        string name = art ? Art : "build-" + digest.Substring(0,10);
        string stagingRoot = root;
        string dir = Path.Combine(root, name);
        status.Text = "Checking " + name + "...";
        status.Refresh();
        using(var data = Assembly.GetExecutingAssembly().GetManifestResourceStream(art ? "art.zip" : "app.zip")) {
            if (Hash(data) != digest) throw new IOException("Damaged installer");
            data.Position = 0;
            using(var zip = new ZipArchive(data, ZipArchiveMode.Read)) {
                if (Directory.Exists(dir) || File.Exists(dir)) {
                    if (Directory.Exists(dir) && Matches(dir,zip)) return dir;
                    if (!art) throw new IOException("Existing game differs. No game files replaced.");
                    root = Path.Combine(root, "Private-" + digest.Substring(0,12));
                    Ensure(root);
                    dir = Path.Combine(root,name);
                    if (Directory.Exists(dir) && Matches(dir,zip)) return dir;
                    if (Directory.Exists(dir) || File.Exists(dir)) throw new IOException("Both artwork folders occupied. No files replaced.");
                }
                string stage = Path.Combine(stagingRoot, "tmp-" + Guid.NewGuid().ToString("N").Substring(0,12));
                Ensure(stage);
                int n = 0;
                foreach(var entry in zip.Entries) {
                    if (entry.Name.Length == 0) continue;
                    var file = Target(stage, entry.FullName);
                    Directory.CreateDirectory(Path.GetDirectoryName(file));
                    entry.ExtractToFile(file);
                    if (++n % 80 == 0) {
                        status.Text = "Installing " + name + "    " + n + " / " + zip.Entries.Count;
                        Application.DoEvents();
                    }
                }
                status.Text = "Verifying " + name + "...";
                status.Refresh();
                if (!Matches(stage, zip)) throw new IOException("Verification failed at " + stage);
                if (!art) File.WriteAllText(Path.Combine(stage,".complete"), Name);
                for (int nTry = 0;; nTry++) {
                    try { Directory.Move(stage,dir); break; }
                    catch (IOException) { if (nTry == 30) throw; }
                    catch (UnauthorizedAccessException) { if (nTry == 30) throw; }
                    System.Threading.Thread.Sleep(250);
                }
                return dir;
            }
        }
    }
    [STAThread] static int Main(string[] args) {
        bool test = args.Length == 1 && args[0] == "--verify";
        if (!test && args.Length != 0) return 2;
        string here = AppDomain.CurrentDomain.BaseDirectory;
        string root = Path.Combine(test ? Path.Combine(here,"Verification") :
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Chayka Private Test"),Name);
        string title = Name + " - Private local test";
        try {
            Application.EnableVisualStyles();
            var choice = test ? DialogResult.Yes : MessageBox.Show("Install the game with the local artwork pack?\n\nYes includes artwork. No installs the game only. Existing preferences are kept.\n\n" + root + "\n\nPrivate use only. Do not redistribute.", title, MessageBoxButtons.YesNoCancel);
            if (choice == DialogResult.Cancel) return 0;
            Ensure(root);
            var form = new Form { Text=title, Width=500, Height=115, ControlBox=false, StartPosition=FormStartPosition.CenterScreen };
            var status = new Label { Top=20, Left=16, Width=460 };
            form.Controls.Add(status);
            if (!test) form.Show();
            string art = choice == DialogResult.Yes ? Install(root,true,status) : null;
            string game = Install(root,false,status);
            string exe = Path.Combine(game, Name + ".exe");
            if (!File.Exists(exe)) throw new IOException("Missing game");
            if (test) {
                File.WriteAllLines(Path.Combine(here,"verified.txt"), new [] {game, art});
                return 0;
            }
            dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            dynamic link = shell.CreateShortcut(Path.Combine(root, "Play Chayka Private.lnk"));
            link.TargetPath = exe;
            link.WorkingDirectory = game;
            link.Save();
            form.Close();
            MessageBox.Show("Installed. Open Play Chayka Private in:\n" + root +
                (art == null ? "" : "\n\nFor local rosters, select this artwork folder if needed:\n" + art +
                 "\n\nUse the NHL metadata picker to select its NHL Metadata subfolder for reviewed matches.") +
                "\n\nThis game uses a separate private test profile. Your regular careers are untouched.", title);
            System.Diagnostics.Process.Start("explorer.exe", "\"" + root + "\"");
            return 0;
        } catch(Exception e) {
            if (test) File.WriteAllText(Path.Combine(here,"error.txt"),e.ToString());
            else MessageBox.Show(e.Message,title);
            return 1;
        }
    }
}
