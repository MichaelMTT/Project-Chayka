using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Diagnostics;
using System.Windows.Forms;
using System.ComponentModel;

class Setup {
    [STAThread] static int Main(string[] args) {
        Application.EnableVisualStyles();
        bool check=args.Length==1 && args[0]=="--verify";
        string dir=check?Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"Verification",Guid.NewGuid().ToString("N").Substring(0,8)):
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","Blue Line", "build-"+Assembly.GetExecutingAssembly().ManifestModule.ModuleVersionId.ToString("N").Substring(0,10));
        var exe=Path.Combine(dir,"BlueLine.exe");
        try {
            if(!check && MessageBox.Show("Install Blue Line for this Windows account?\n\n"+dir+"\n\nA Start menu shortcut will be created. Faceoff RC15 and NHL 27 are required separately for in-game roster tools. Your game and saves will stay in place.","Blue Line Setup",MessageBoxButtons.OKCancel,MessageBoxIcon.Information)!=DialogResult.OK)return 0;
            var window=new Form{Text="Installing Blue Line",Width=440,Height=118,ControlBox=false,StartPosition=FormStartPosition.CenterScreen};
            var label=new Label{Text="Preparing the desktop app…",Left=18,Top=12,Width=390};
            var bar=new ProgressBar{Left=18,Top=42,Width=390};
            if(!check){window.Controls.Add(label);window.Controls.Add(bar);window.Show();Application.DoEvents();}
            if(!File.Exists(Path.Combine(dir,".complete"))){
                if(Directory.Exists(dir))throw new IOException("A partial installation already exists at "+dir);
                var stage=Path.Combine(Path.GetDirectoryName(dir),"tmp-"+Guid.NewGuid().ToString("N").Substring(0,8));
                Directory.CreateDirectory(stage);
                using(var payload=Assembly.GetExecutingAssembly().GetManifestResourceStream("app.zip"))
                using(var zip=new ZipArchive(payload,ZipArchiveMode.Read)){
                    bar.Maximum=zip.Entries.Count;
                    int i=0;
                    foreach(var entry in zip.Entries){
                        string target=Path.GetFullPath(Path.Combine(stage,entry.FullName));
                        if(!target.StartsWith(stage+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new IOException("Invalid package path");
                        Directory.CreateDirectory(Path.GetDirectoryName(target));
                        if(entry.Name.Length!=0)entry.ExtractToFile(target);
                        if(++i%40==0&&!check){bar.Value=i;label.Text="Installing Blue Line    "+(100*i/bar.Maximum)+"%";Application.DoEvents();}
                    }
                }
                File.WriteAllText(Path.Combine(stage,".complete"),"Blue Line");
                Directory.Move(stage,dir);
            }
            if(!File.Exists(exe))throw new IOException("Missing executable");
            if(check){
                File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"verified.txt"),dir);
                return 0;
            }
            dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            dynamic shortcut=shell.CreateShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs),"Blue Line.lnk"));
            shortcut.TargetPath=exe;
            shortcut.WorkingDirectory=dir;
            shortcut.Save();
            window.Close();
            if(MessageBox.Show("Blue Line is installed. Open it now?","Blue Line",MessageBoxButtons.YesNo)==DialogResult.Yes)
                Process.Start(new ProcessStartInfo(exe){WorkingDirectory=dir});
            return 0;
        }catch(Exception ex){
            if(check)File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"setup-error.txt"),ex.ToString());
            else MessageBox.Show(ex.Message,"Blue Line Setup",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}
