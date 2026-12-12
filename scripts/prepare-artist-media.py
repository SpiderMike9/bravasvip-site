#!/usr/bin/env python3
"""Make the two public files for an artist from a supplied original.
Usage: python3 scripts/prepare-artist-media.py dj-ike /path/to/original.png
Writes assets/artists/<id>-evergreen.webp (1122x1402) and <id>-thumb.webp (640x360).
Refuses sources that are not 4:5 portrait (never crops a likeness). Originals are NOT copied into the repo.
Afterwards: add both files to compliance/image-review.json, get management approval, then set media in artists.json."""
import sys,os
from PIL import Image
if len(sys.argv)!=3: sys.exit(__doc__)
aid,src=sys.argv[1],sys.argv[2]
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
im=Image.open(src).convert('RGB');w,h=im.size
if w<1122 or abs(w/h-0.8)>0.01: sys.exit('Source is %dx%d. Needs 4:5 portrait (for example 2244x2805) and at least 1122 px wide.'%(w,h))
out=os.path.join(root,'assets/artists');os.makedirs(out,exist_ok=True)
im.resize((1122,1402),Image.LANCZOS).save(os.path.join(out,aid+'-evergreen.webp'),'WEBP',quality=82,method=6)
# landscape thumbnail: whole flyer contained on a dark 16:9 canvas, not cropped
t=Image.new('RGB',(640,360),(10,8,6));f=im.resize((288,360),Image.LANCZOS);t.paste(f,((640-288)//2,0))
t.save(os.path.join(out,aid+'-thumb.webp'),'WEBP',quality=82,method=6)
print('wrote',aid+'-evergreen.webp','and',aid+'-thumb.webp')
