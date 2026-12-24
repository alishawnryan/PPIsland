"""Pack Blender render outputs without adding a video decoder or timer to the app."""
from pathlib import Path
from PIL import Image
import sys

def pack(folder):
    size=112
    sheet=Image.new('RGBA',(size*12,size*10))
    frames=[]
    for index in range(120):
        with Image.open(folder/('cat-%04d.png'%(index+1))) as src:
            rgba=src.convert('RGBA').resize((size,size),Image.Resampling.LANCZOS)
            sheet.paste(rgba,((index%12)*size,(index//12)*size))
            frames.append(rgba)
    sheet.save(Path(__file__).with_name('mooncat.webp'),quality=88,method=6)
    sequence=[]
    for first,last in [(2,25),(26,38),(39,72),(73,120)]:
        sequence.extend(frames[first-1:last]+[frames[0]]*15)
    sequence[0].save(folder/'Mooncat-preview.webp',save_all=True,append_images=sequence[1:],duration=34,loop=0,quality=90)
if __name__=='__main__':
    pack(Path(sys.argv[1]))
