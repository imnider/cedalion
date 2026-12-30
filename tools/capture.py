"""Opens Claude Code in a simulated terminal, runs the given steps and saves each screen
as .png and .txt in tools/out.

  python capture.py NAME COLUMNS ROWS [step ...]

Steps:  size=95      changes the width       click=MCP   clicks a panel heading
        wheel=6      turns the wheel         type=hello  types without sending
        drag=Git     presses and drags a little before releasing
        down=6       moves down and presses Enter
        msg=/panel   types and sends (spends tokens if it is a message)

Variables:  FOLDER      where the session opens (this repo by default)
            INSTALLED=1 uses the installed copy instead of this repo's
            EXAMPLE=1   made-up path and usage limits, for public captures
            SESSION=id  resumes a copy of that session (to see /timeline, for example)
            CLAUDE_CONFIG_DIR  to try an empty configuration
"""
import re,sys,os,time,threading,winpty,pyte
from PIL import Image,ImageDraw,ImageFont
HERE=os.path.dirname(os.path.abspath(__file__)); REPO=os.path.dirname(HERE)
if len(sys.argv)<4: sys.exit(__doc__)
os.makedirs(os.path.join(HERE,'out'),exist_ok=True)
out,cols,rows=os.path.join(HERE,'out',sys.argv[1]),int(sys.argv[2]),int(sys.argv[3])
env={k:v for k,v in os.environ.items() if not k.startswith('CLAUDECODE') and not k.startswith('CLAUDE_CODE_')}
env.update(COLORTERM='truecolor',TERM='xterm-256color')
command=['claude','--model','haiku']+([] if os.environ.get('INSTALLED') else ['--plugin-dir',REPO])
if os.environ.get('SESSION'): command+=['--resume',os.environ['SESSION'],'--fork-session']
p=winpty.PtyProcess.spawn(command,dimensions=(rows,cols),env=env,cwd=os.environ.get('FOLDER',REPO))
class Scr(pyte.Screen):
    def select_graphic_rendition(self,*a,**k):
        super().select_graphic_rendition(*a,**k)
        i=0
        while i<len(a):
            if a[i] in (38,48): i+= 5 if i+1<len(a) and a[i+1]==2 else 3; continue
            if a[i]==2: self.cursor.attrs=self.cursor.attrs._replace(blink=True)
            if a[i] in (0,22): self.cursor.attrs=self.cursor.attrs._replace(blink=False)
            i+=1
scr=Scr(cols,rows); st=pyte.Stream(scr); last=[time.time()]
def rd():
    while True:
        try: d=p.read(65536)
        except Exception: return
        last[0]=time.time()
        try: st.feed(re.sub(r'\x1b\[[<>=?][\d;]*u','',d))  # extended keyboard: pyte doesn't understand it
        except Exception: pass
threading.Thread(target=rd,daemon=True).start()
def visible(lines,y,x):
    # With EXAMPLE=1 the path and the usage limits are made up, for public captures.
    if os.environ.get('EXAMPLE'):
        r=re.search(r'~[\\/]\S+',lines[y])
        if r and r.start()<=x<r.end():
            n=r.end()-r.start(); path='~/projects/shop'[:n]
            return (path.center(n) if r.start()>9 else path.ljust(n))[x-r.start()]
    m=re.search(r'(Session|Week|Sesión|Semana)\s+(\d+%.*?)\s*$',lines[y])
    if not os.environ.get('EXAMPLE') or not m: return scr.buffer[y][x].data
    figure='25% · 3h 10m' if m[1] in ('Session','Sesión') else '40% · 4d 6h'
    start=m.end(2)-len(figure)
    if start<=x<m.end(2): return figure[x-start]
    return ' ' if m.start(2)<=x<start else scr.buffer[y][x].data
def shot(n):
    f=ImageFont.truetype('C:/Windows/Fonts/CascadiaMono.ttf',16) if os.path.exists('C:/Windows/Fonts/CascadiaMono.ttf') else ImageFont.truetype('C:/Windows/Fonts/consola.ttf',16)
    symbols=ImageFont.truetype('C:/Windows/Fonts/seguisym.ttf',13)
    w,h=9,19; im=Image.new('RGB',(cols*w,rows*h),'#0c0c0c'); d=ImageDraw.Draw(im)
    names=dict(red='#c50f1f',green='#13a10e',brown='#c19c00',blue='#0037da',magenta='#881798',cyan='#3a96dd',white='#cccccc',black='#0c0c0c')
    c=lambda v,df: df if v=='default' else names.get(v) or ('#'+v if len(v)==6 else '#888888')
    lines=scr.display
    for y in range(rows):
        for x in range(cols):
            k=scr.buffer[y][x]; fg,bg=c(k.fg,'#cccccc'),c(k.bg,'#0c0c0c')
            if k.blink and fg.startswith('#'): fg='#'+''.join('%02x'%(int(fg[i:i+2],16)*6//10) for i in (1,3,5))
            if k.reverse: fg,bg=bg,fg
            if bg!='#0c0c0c': d.rectangle([x*w,y*h,x*w+w-1,y*h+h-1],fill=bg)
            t=visible(lines,y,x)
            if t.strip(): d.text((x*w,y*h),t,font=symbols if t in '✦✧✳✶✻✽✢♥♪♫✕✉✔⚠' else f,fill=fg)
    im.save(f'{out}-{n}.png'); open(f'{out}-{n}.txt','w',encoding='utf-8').write('\n'.join(l.rstrip() for l in scr.display))
def quiet(q,m):
    t=time.time(); time.sleep(1.5)
    while time.time()-t<m and time.time()-last[0]<q: time.sleep(.2)
quiet(1.5,12)
for _ in range(5):
    s='\n'.join(scr.display)
    if 'Trust' in s or 'trust' in s: break
    if 'API key' in s and 'Yes' in s: p.write('\x1b[A'); time.sleep(.4); p.write('\r'); quiet(1.5,6)
if 'Trust this folder' in '\n'.join(scr.display):
    p.write('\x1b[B'); time.sleep(.5); p.write('\r'); quiet(2,12)
shot('home')
def size(c):
    global cols
    cols=c; scr.resize(rows,c); p.setwinsize(rows,c); time.sleep(3.5)
def say(x): p.write(x); time.sleep(.8); p.write('\r'); time.sleep(2.5)
time.sleep(5); shot('ini')
for i,step in enumerate(sys.argv[4:],1):
    n,v=step.split('=',1)
    if n=='size': size(int(v))
    elif n=='click':
        y=[f for f in range(rows) if any(m+' '+v in scr.display[f] for m in '▾▸')]
        if y:
            x=scr.display[y[0]].index(v)+1
            p.write(f'\x1b[<0;{x+1};{y[0]+1}M'); time.sleep(.1); p.write(f'\x1b[<0;{x+1};{y[0]+1}m'); time.sleep(1.2)
        else: print('not found:',v)
    elif n=='drag':  # presses and releases a few columns further on
        y=[f for f in range(rows) if any(m+' '+v in scr.display[f] for m in '▾▸')][0]; x=scr.display[y].index(v)+1
        p.write(f'\x1b[<0;{x};{y+1}M'); time.sleep(.08)
        for dx in (1,2,3): p.write(f'\x1b[<32;{x+dx};{y+1}M'); time.sleep(.05)
        p.write(f'\x1b[<0;{x+3};{y+1}m'); time.sleep(1.2)
    elif n=='wheel': [(p.write(f'\x1b[<65;{cols-12};{rows*2//3-4}M'),time.sleep(.12)) for _ in range(int(v))]; time.sleep(.8)
    elif n=='type': p.write(v); time.sleep(1)
    elif n=='down': [ (p.write('\x1b[B'),time.sleep(.3)) for _ in range(int(v))]; shot('choose'); p.write('\r'); time.sleep(2.5)
    else: say(v)
    shot(f'{i}-{n}')
p.write('\x03'); time.sleep(.3); p.write('\x03')
t=time.time()
while p.isalive() and time.time()-t<6: time.sleep(.2)
if p.isalive(): p.terminate(force=True)
