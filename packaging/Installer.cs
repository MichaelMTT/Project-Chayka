using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Diagnostics;
using System.Windows.Forms;
using System.ComponentModel;

class Setup {
    const string Name="Project Chayka", Exe="Project Chayka.exe", About="Your careers stay in your Windows account when you update.";
    [STAThread] static int Main(string[] args) {
        Application.EnableVisualStyles();
        bool check=args.Length==1 && args[0]=="--verify";
        string dir=check?Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"Verification",Guid.NewGuid().ToString("N").Substring(0,8)):
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs",Name,"build-"+Assembly.GetExecutingAssembly().ManifestModule.ModuleVersionId.ToString("N").Substring(0,10));
        var exe=Path.Combine(dir,Exe);
        try {
            if(!check && MessageBox.Show("Install "+Name+" for this Windows account?\n\n"+dir+"\n\nA Start menu shortcut will be created. "+About,Name+" Setup",MessageBoxButtons.OKCancel,MessageBoxIcon.Information)!=DialogResult.OK)return 0;
            var window=new Form{Text="Installing "+Name,Width=440,Height=118,ControlBox=false,StartPosition=FormStartPosition.CenterScreen};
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
                        if(++i%40==0&&!check){bar.Value=i;label.Text="Installing "+Name+"    "+(100*i/bar.Maximum)+"%";Application.DoEvents();}
                    }
                }
                File.WriteAllText(Path.Combine(stage,".complete"),Name);
                // A virus scanner may still hold the new files open, and Windows then refuses to rename the folder.
                for(int wait=0;;wait++){
                    try{Directory.Move(stage,dir);break;}
                    catch(Exception e){
                        if(!(e is IOException||e is UnauthorizedAccessException))throw;
                        if(wait==120){try{Directory.Delete(stage,true);}catch(Exception){}throw;}
                        label.Text="Waiting for Windows to check the files…";Application.DoEvents();
                        System.Threading.Thread.Sleep(500);
                    }
                }
            }
            if(!File.Exists(exe))throw new IOException("Missing executable");
            if(check){
                File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"verified.txt"),dir);
                return 0;
            }
            dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            dynamic shortcut=shell.CreateShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs),Name+".lnk"));
            shortcut.TargetPath=exe;
            shortcut.WorkingDirectory=dir;
            shortcut.Save();
            window.Close();
            if(MessageBox.Show(Name+" is installed. Open it now?\n\nOriginal teams and generated artwork are included. To use your own players, coach photos and logos, choose Set up local rosters on the main menu. Keep Chayka Assets outside the versioned build folder.",Name,MessageBoxButtons.YesNo)==DialogResult.Yes)
                Process.Start(new ProcessStartInfo(exe){WorkingDirectory=dir});
            return 0;
        }catch(Exception ex){
            if(check)File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"setup-error.txt"),ex.ToString());
            else MessageBox.Show(ex.Message,Name+" Setup",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}
