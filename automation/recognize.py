"""Use the bundled English OCR engine or development Tesseract CLI."""
from pathlib import Path
import io, subprocess

def read(image, psm=7):
    data=Path(__file__).resolve().parents[1]/'tessdata'
    if (data/'eng.traineddata').exists():
        import tesserocr
        with tesserocr.PyTessBaseAPI(path=str(data),lang="eng",psm=psm) as api:
            api.SetImage(image)
            return api.GetUTF8Text().strip().upper()
    buf=io.BytesIO()
    image.save(buf,'PNG')
    return subprocess.check_output(['tesseract','stdin','stdout','--psm',str(psm)],input=buf.getvalue(),timeout=6).decode().strip().upper()
