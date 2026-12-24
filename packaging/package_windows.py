"""Build a per-user x64 Windows package. Run from the repository root after npm run build."""
import shutil, sys, subprocess,zipfile,json
from pathlib import Path
from uuid import uuid4

def copy(src,dst):
    shutil.copytree(src,dst,ignore=shutil.ignore_patterns('__pycache__','*.pyc','.lock','*.pdb','.git','*.db'))
# The app resolves its helpers relative to these folders, in development and once installed.
APP_FOLDERS=['src/main','python','automation','dist','vendor']

def stage_app(app,source=Path('.')):
    app.mkdir(parents=True)
    for f in ['package.json','README.md']:shutil.copy2(source/f,app)
    for directory in APP_FOLDERS:copy(source/directory,app/directory)
    # Day advancement was retired in 1.1.1 and is not shipped.
    (app/'automation/advance.ps1').unlink(missing_ok=True)

def build():
    root=Path("release")/("stage-"+uuid4().hex[:8])
    copy('node_modules/electron/dist',root)
    (root/'electron.exe').rename(root/'BlueLine.exe')
    (root/'resources/default_app.asar').unlink(missing_ok=True)
    app=root/'resources/app'
    stage_app(app)
    runtime=app/'runtime'
    runtime.mkdir()
    base=Path(sys.base_prefix)
    for f in [*base.glob('*.dll'),base/'python.exe',base/'LICENSE.txt']:shutil.copy2(f,runtime)
    shutil.copy2(base/'python.exe',runtime/'py.exe')
    for sub in ['DLLs','Lib']:
        shutil.copytree(base/sub,runtime/sub,ignore=shutil.ignore_patterns('site-packages','__pycache__','*.pyc','idlelib','tkinter','test','ensurepip'))
    packages=runtime/'Lib/site-packages'
    copy('.venv/Lib/site-packages',packages)
    shutil.copytree('release/extra',packages,dirs_exist_ok=True,ignore=shutil.ignore_patterns('__pycache__','.lock'))
    (app/'tessdata').mkdir()
    shutil.copy2('C:/Program Files/Tesseract-OCR/tessdata/eng.traineddata',app/'tessdata')
    (Path('release')/'stage.txt').write_text(str(root.resolve()))
    print(root.resolve())
def package():
    root=Path(Path('release/stage.txt').read_text())
    payload=Path("release/app.zip")
    with zipfile.ZipFile(payload,"w",zipfile.ZIP_DEFLATED,compresslevel=4,strict_timestamps=False) as bundle:
        for f in root.rglob("*"):
            rel=f.relative_to(root)
            if set(rel.parts)&{'trials','__pycache__','.venv','node_modules'}:continue
            if f.is_file():
                if f.name in ("DATA","INDEX") or f.suffix==".db":raise ValueError("Unexpected user data")
                bundle.write(f,rel.as_posix())
    installer()

def installer():
    subprocess.run([r"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe","/nologo","/target:winexe","/platform:x64","/r:System.IO.Compression.dll","/r:System.IO.Compression.FileSystem.dll","/r:Microsoft.CSharp.dll","/resource:release/app.zip,app.zip","/out:release/Blue-Line-Setup.exe",r"packaging\Installer.cs"],check=True)
    subprocess.run([str(Path("release/Blue-Line-Setup.exe").resolve()),"--verify"],check=True)

if __name__=="__main__":
    build()
    package()
