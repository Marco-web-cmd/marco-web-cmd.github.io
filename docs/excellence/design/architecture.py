from math import sin,cos,pi
def building():
 out=['''<svg viewBox="0 0 700 505" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" fill="none" stroke-linejoin="round" stroke-linecap="round">
 <defs>
 <linearGradient id="slab" x2="0.5" y2="1"><stop stop-color="#7cabc5"/><stop offset="1" stop-color="#284e70"/></linearGradient>
 <linearGradient id="tile" x2=".8" y2=".9"><stop stop-color="#1b364f"/><stop offset="1" stop-color="#355a73"/></linearGradient>
 <linearGradient id="window" x2="0.23" y2="1"><stop stop-color="#ffc38e"/><stop offset=".18" stop-color="#c88153"/><stop offset=".65" stop-color="#663f36"/><stop offset="1" stop-color="#243249"/></linearGradient>
 <linearGradient id="blueglass" x2=".23" y2="1"><stop stop-color="#132139"/><stop offset=".5" stop-color="#1f4059"/><stop offset="1" stop-color="#477388"/></linearGradient>
 <linearGradient id="edge" x2="1" y2=".1"><stop stop-color="#89b1c8"/><stop offset="1" stop-color="#c0d8dd"/></linearGradient>
 <linearGradient id="wood" x2=".1" y2="1"><stop stop-color="#ab694c"/><stop offset=".65" stop-color="#59362f"/><stop offset="1" stop-color="#292939"/></linearGradient>
 <radialGradient id="fadegrid"><stop offset=".48" stop-color="white"/><stop offset="1" stop-color="black"/></radialGradient>
 <mask id="fading"><rect width="700" height="505" fill="url(#fadegrid)"/></mask>
 <filter id="glow" x="-60%" y="-80%" width="220%" height="260%"><feGaussianBlur stdDeviation="3"/></filter>
 </defs>''']
 def xy(x,y,z=0):return (277+x*32-y*24,219+10*x+12*y-29*z)
 def line(pts,stroke='#91c6e7',width=.85,fill='none',op=1,extra=''):
    p=" ".join("%.2f,%.2f"%xy(*pt) for pt in pts)
    tag='polygon' if fill!='none' else 'polyline'
    out.append(f'<{tag} points="{p}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" opacity="{op}" {extra}/>')
 def seg(a,b,*args):line([a,b],*args)
 def box(x,y,z,x2,y2,z2,top='url(#slab)',front='url(#edge)',side='#436379',edge='#bcdef1',sw=1):
    A,B,C,D=(x,y,z2),(x2,y,z2),(x2,y2,z2),(x,y2,z2)
    if z2!=z:
        line([D,C,(x2,y2,z),(x,y2,z)],edge,sw,front)
        line([B,C,(x2,y2,z),(x2,y,z)],edge,sw,side)
    line([A,B,C,D],edge,sw,top)
 def pane(start,end,d,z,h,n,side=False,warm=False):
    def pp(u,v):return (d,u,v) if side else (u,d,v)
    a,b,c,e=pp(start,z),pp(end,z),pp(end,z+h),pp(start,z+h)
    line([a,b,c,e],'#92b6cb',.8,'url(#window)' if warm else 'url(#blueglass)')
    for j in range(n):
        pos=start+(end-start)*(j+.5)/n
        seg(pp(pos-.21,z+h*.22),pp(pos+.16,z+h*.86),'#c4e7ef',3,'none',.1)
    if warm:
        for zz in [h-.19,h-.12]:
            seg(pp(start,z+zz),pp(end,z+zz),'#ffdfae',1.25)
        for j in range(n*6):
            pos=start+(end-start)*j/(n*6)
            seg(pp(pos,z+.03),pp(pos,z+h-.3),'#ffe3bd',.65,'none',.16)
    for j in range(n+1):
        pos=start+(end-start)*j/n
        seg(pp(pos,z),pp(pos,z+h),'#0a1a2c',3)
        seg(pp(pos+.03,z),pp(pos+.03,z+h),'#90aec1',.66)
    seg(a,b,'#afcede',1.35)
 def glow(a,b):
    seg(a,b,'#ff9944',5,'none',.95,'filter="url(#glow)"')
    seg(a,b,'#ffe5bd',1.7)
 def guide(a,b,col='#79bddb',opacity=.54):
    seg(a,b,col,.75,'none',opacity,'stroke-dasharray="4 5"')
 def plant(x,y,h):
    box(x-.27,y-.27,0,x+.27,y+.27,.44,'#526351','#193646','#102534','#9ed1cb',.75)
    for i in range(13):
        r=.29+.13*sin(i*2);a=2*i*pi/13;z=h*(.68+.21*cos(i*3))
        line([(x,y,.4),(x+r*.5*cos(a),y+r*.6*sin(a),.3+z*.76),(x+r*cos(a),y+r*sin(a),.45+z),(x+r*.67*cos(a+.6),y+r*sin(a+.6),.26+z*.54)],'#7faeac',.5,['#335e64','#244d54','#183b43'][i%3])
 out.append('<g mask="url(#fading)">')
 for i in range(-10,22):
    for j in range(2):
        pts=[(i,-14,.02),(i,24,.02)]
        if j:pts=[(y,x,z) for x,y,z in pts]
        seg(*pts,'#99c9e6',.8 if i%4==0 else .55,'none',.3 if i%4==0 else .16)
 out.append('</g>')
 for x,y in [(0,0),(0,7),(10,0),(10,7),(7,7),(.6,6.6)]:
    guide((x,y,-1),(x,y,7.44))
 for z in [3.3,6.52]:
    for y in [0,7]:guide((-1,y,z),(11.3,y,z))
    for x in [0,10]:guide((x,-1.6,z),(x,8.5,z))
 box(-.5,-.4,-.23,10.45,7.6,0,'#1a354c','#477289','#274965','#88bbd1',.85)
 box(-.5,5.85,-.22,7.9,8.5,.04,'url(#tile)','#34546b','#0d263a','#92b4ce',.7)
 for i in range(14):seg((-.48,6+i*.18,.06),(7.87,6+i*.18,.06),'#9dcbdf',.45,'none',.5)
 for j in range(1,8):seg((j,6,.06),(j,8.5,.06),'#9dcbdf',.5,'none',.6)
 for i in range(3):box(3.55,8.45+i*.25,-.32,6.75,8.72+i*.25,-.1-i*.1,'#42657e','#143249','#0e2234','#a6c1cc',.65)
 box(.12,.2,.04,9.82,6.3,3.06,'url(#slab)','#162b41','#10243c','#c8dfe8')
 pane(.55,5.82,6.31,.1,2.77,5,warm=True)
 pane(6.11,9.45,6.31,.1,2.77,3)
 pane(.48,2.6,9.83,.08,2.81,2,True,True)
 pane(2.84,5.95,9.83,.08,2.81,3,True)
 for i in range(6):
    x=5.84+i*.131;seg((x,6.45,.09),(x,6.45,2.99),'#d59260',2.45)
 for x in [.12,7.33,9.6]:
    box(x,6.29,.04,x+.24,6.97,3.18)
 glow((.12,6.5,2.89),(9.82,6.5,2.89))
 plant(9,7.04,1.56)
 plant(.4,7.55,1.81)
 plant(1,7.64,.81)
 box(-.03,.02,3.02,10.05,7.15,3.33,'url(#tile)')
 box(.42,0,3.33,8.83,5.39,6.21,'url(#tile)','#223447','#19334c')
 pane(.72,4.52,5.4,3.36,2.68,4)
 pane(4.62,8.69,5.4,3.36,2.68,4,warm=True)
 pane(.26,5.2,8.85,3.35,2.68,5,True)
 box(-.05,4.02,3.34,2.68,6.83,6.2,'url(#tile)','url(#wood)','#253951','#c6d9db',1)
 for i in range(20):
    x=.02+i*.136;seg((x,6.85,3.37),(x,6.85,6.19),'#fab778',1.25,'none',.84)
 for i in range(5):seg((2.7,5.62+i*.234,3.37),(2.7,5.62+i*.234,6.19),'#94b7c8',.8)
 box(8.82,.05,3.33,9.16,.52,6.14)
 box(8.82,5.08,3.33,9.16,6.16,6.14)
 for j in range(4):
    xx=2.76+1.79*j
    line([(xx,7,3.34),(xx+1.79,7,3.34),(xx+1.79,7,4.3),(xx,7,4.3)],'#d1f6fc',.75,'#698fa3',.57)
 line([(9.93,7,3.34),(9.93,.16,3.34),(9.93,.16,4.3),(9.93,7,4.3)],'#d1f6fc',.8,'#557790',.54)
 line([(2.69,7,4.3),(9.94,7,4.3),(9.94,.1,4.3)],'#d5faff',1.23)
 for j in range(1,4):seg((9.93,j*1.72,3.34),(9.93,j*1.72,4.3),'#bed1dd',.8)
 glow((-.03,6.92,6.05),(9.7,6.92,6.05))
 glow((9.7,6.92,6.05),(9.7,.1,6.05))
 box(-.23,-.22,6.09,9.83,6.99,6.47,'url(#slab)')
 box(.03,.07,6.47,9.54,6.72,6.47,'url(#tile)','#ccc','#ddd','#9dc6d8',.9)
 for j in range(12):seg((.1,.12+j*.59,6.48),(9.48,.12+j*.59,6.48),'#b2dcff',.62,'none',.45)
 for j in range(1,6):seg((.1+j*1.56,.12,6.48),(.1+j*1.56,6.66,6.48),'#96cde4',.55,'none',.4)
 for j in range(4):
    for i in range(2):
        x=1.28+j*1.48;y=1.05+i*1.68
        line([(x,y,6.72),(x+1.38,y,6.72),(x+1.38,y+1.55,6.49),(x,y+1.55,6.49)],'#b9e3ed',.85,'#193550')
        for k in range(1,4):seg((x+k*.344,y,6.72),(x+k*.344,y+1.55,6.49),'#6590af',.6)
        for k in range(1,4):seg((x,y+k*.388,6.72-k*.057),(x+1.38,y+k*.388,6.72-k*.057),'#6590af',.6)
 for x,y,z in [(0,7,6.47),(10,7,3.32),(9.83,-.22,6.47),(-.23,-.22,6.47)]:
    a,b=xy(x,y,z)
    out.append(f'<g transform="translate({a} {b})"><circle r="6.8" fill="#ffb872" fill-opacity=".12" stroke="#ffcd97" stroke-width=".6"/><circle r="2.4" fill="#ffdbac"/></g>')
 for x in [0,10]:
    guide((x,8.4,0),(x,10.24,0))
    seg((x-.07,9.4,0),(x+.07,9.96,0),'#e7b487',1)
 seg((0,9.7,0),(10,9.7,0),'#dcaa7a',.9)
 out.append('<text x="179" y="391" transform="rotate(17.35 179 391)" font-size="12" font-family="monospace" letter-spacing="2.2" fill="#ffcb97">10,00 m</text></svg>')
 return ''.join(out)
