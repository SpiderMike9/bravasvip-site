#!/usr/bin/env python3
"""Generate BRAVAS-branded typographic artwork (no people, no likeness) for artists and events that have no flyer yet.
Replace any of these files with the official artwork when it arrives (same file name, or update artists.json / flyers.json)."""
import os,sys
from PIL import Image,ImageDraw,ImageFont
root=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
SER='/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf';SERI='/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf' ;SAN='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
GOLD=(200,164,120);GOLD_D=(150,120,84);INK=(23,16,20);CREAM=(244,239,230)
W,H=1122,1402
def font(p,s):
    try:return ImageFont.truetype(p,s)
    except Exception:return ImageFont.load_default()
def spaced(d,xy,text,f,fill,track=0,anchor='c'):
    widths=[d.textlength(c,font=f) for c in text];total=sum(widths)+track*(len(text)-1);x=xy[0]-total/2
    for c,w in zip(text,widths):d.text((x,xy[1]),c,font=f,fill=fill,anchor='lm');x+=w+track
def card(lines,sub,kicker):
    im=Image.new('RGB',(W,H),INK);d=ImageDraw.Draw(im)
    for i in range(H):  # soft vignette gradient
        t=i/H;c=int(8+14*(1-abs(t-0.45)*2)) ;d.line([(0,i),(W,i)],fill=(23+c//2,16+c//3,20+c//3))
    d.rectangle([34,34,W-35,H-35],outline=GOLD,width=3);d.rectangle([50,50,W-51,H-51],outline=GOLD_D,width=1)
    spaced(d,(W/2,150),'BRAVAS',font(SER,92),GOLD,track=26)
    spaced(d,(W/2,228),'PRIVATE SOCIAL LOUNGE',font(SAN,24),GOLD_D,track=9)
    d.line([(W/2-90,300),(W/2+90,300)],fill=GOLD,width=2)
    spaced(d,(W/2,420),kicker,font(SAN,30),CREAM,track=10)
    y=640
    for l in lines:
        size=190 if len(l)<=8 else 150 if len(l)<=11 else 118
        d.text((W/2,y),l,font=font(SER,size),fill=GOLD,anchor='mm');y+=size+30
    d.line([(W/2-90,H-470),(W/2+90,H-470)],fill=GOLD,width=2)
    for i,s in enumerate(sub):spaced(d,(W/2,H-400+i*58),s,font(SAN,30),CREAM,track=6)
    spaced(d,(W/2,H-150),'113-A GOLDSBORO ST. · WILSON, NC',font(SAN,24),GOLD_D,track=5)
    spaced(d,(W/2,H-105),'BRAVASVIP.COM',font(SAN,24),GOLD_D,track=7)
    return im
def thumb(im):
    t=Image.new('RGB',(640,360),(10,8,6));t.paste(im.resize((288,360),Image.LANCZOS),((640-288)//2,0));return t
def save(im,path,q=84):
    os.makedirs(os.path.dirname(path),exist_ok=True);im.save(path,'WEBP',quality=q,method=6)
artists={'dj-ike':['DJ IKE'],'dj-juice':['DJ JUICE'],'dj-mike-wells':['DJ MIKE','WELLS']}
for aid,lines in artists.items():
    im=card(lines,['LIVE DJ ENTERTAINMENT','CHECK THE CALENDAR FOR DATES'],'AT BRAVAS')
    save(im,os.path.join(root,f'assets/artists/{aid}-evergreen.webp'));save(thumb(im),os.path.join(root,f'assets/artists/{aid}-thumb.webp'))
tyler=card(['TYLER'],['GUITAR · LIVE DRUMMER','MONDAY, DECEMBER 14'],'LIVE AT BRAVAS')
print('wrote brand cards')
