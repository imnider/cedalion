"""Lámina con los cuadros de la mascota (antes: node mascot.mjs).

  python mascot.py [cuadro,cuadro,...]     sin lista, uno de cada siete
  python mascot.py gif                     la rutina completa, animada
"""
import json,os,sys
SALIDA=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out')
from PIL import Image,ImageDraw,ImageFont
F=json.load(open(os.path.join(SALIDA,'mascot.json'),encoding='utf-8')); f=ImageFont.truetype('C:/Windows/Fonts/CascadiaMono.ttf',16); sym=ImageFont.truetype('C:/Windows/Fonts/seguisym.ttf',13)
B=' ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█'; w,h=9,19
def img(fr):
    im=Image.new('RGB',(37*w,5*h),'#0c0c0c'); d=ImageDraw.Draw(im)
    for y,row in enumerate(fr):
        x=0
        for r in row:
            c='#d97757' if r['color']=='claude' else r['color']
            for ch in r['text']:
                if ch in B and ch!=' ':
                    b=B.index(ch)
                    for bit,(dx,dy) in enumerate([(0,0),(1,0),(0,1),(1,1)]):
                        if b>>bit&1: d.rectangle([x*w+(0,5)[dx],y*h+(0,10)[dy],x*w+(4,8)[dx],y*h+(9,18)[dy]],fill=c)
                elif r.get('isFace'): d.rectangle([x*w,y*h,x*w+8,y*h+18],fill=c); d.text((x*w,y*h),ch,font=f,fill='#1e1e1e')
                elif ch!=' ': d.text((x*w,y*h),ch,font=sym if ch in '♥♪♫✦✧✢✳✶✻✽●' else f,fill=c)
                x+=1
    return im
if sys.argv[1:]==['gif']:
    cuadros=[img(c).resize((37*w*2,5*h*2),Image.NEAREST).quantize(16) for c in F]
    cuadros[0].save(os.path.join(SALIDA,'mascot.gif'),save_all=True,append_images=cuadros[1:],duration=100,loop=0,optimize=True)
    sys.exit()
ids=[int(a) for a in sys.argv[1].split(',')] if len(sys.argv)>1 else range(0,len(F),7)
C=4; ims=[(i,img(F[i])) for i in ids]; R=-(-len(ims)//C); o=Image.new('RGB',(C*(37*w+6),R*(5*h+6)),'#444')
d=ImageDraw.Draw(o)
for k,(i,m) in enumerate(ims): p=(k%C*(37*w+6),k//C*(5*h+6)); o.paste(m,p); d.text((p[0]+3,p[1]+2),str(i),fill='#777')
o.save(os.path.join(SALIDA,'mascot.png'))
