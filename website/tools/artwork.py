"""Original mathematical line drawings for the library."""
from pathlib import Path
from math import sin,cos,pi,sqrt,hypot,tau
a=Path(__file__).resolve().parents[1]/'public'/'assets'
def xy(q):return ' '.join('%g'%round(v,2) for v in q[:2])
def path(pts,att='',closed=False):return '<path d="M'+' '.join(map(xy,pts))+('Z' if closed else '')+'" '+att+'/>'
def dot(p,r,fill,att=''):return f'<circle cx="{p[0]:.2f}" cy="{p[1]:.2f}" r="{r}" fill="{fill}" {att}/>'
def txt(x,y,v,size=14):return f'<text x="{x}" y="{y}" fill="currentColor" stroke="none" font-family="Georgia,serif" font-style="italic" font-size="{size}" text-anchor="middle">{v}</text>'
def write(name,w,h,s,c='#294293'):
 (a/(name+'.svg')).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" fill="none" stroke="currentColor" color="{c}" stroke-linecap="round" stroke-linejoin="round">'+s+'</svg>')
def knot():
 # A trefoil projected orthographically. At each cross section N and B span
 # the normal plane. The half rings facing the viewer determine the weave.
 def f(t):
  x,y,z=sin(t)+2*sin(2*t),cos(t)-2*cos(2*t),-1.12*sin(3*t)
  y,z=y*cos(.41)+z*sin(.41),z*cos(.41)-y*sin(.41)
  x,y=x*cos(.35)-y*sin(.35),x*sin(.35)+y*cos(.35)
  return (x,y,z)
 def tube(t,u):
  x,y,z=f(t);dx,dy,dz=[b-a for a,b in zip(f(t-.001),f(t+.001))]
  h=hypot(dx,dy);l=hypot(h,dz);r=.43
  c,s=r*cos(u),r*sin(u)
  return (264+60*(x+c*dy/h-s*dx*dz/(l*h)),182+50*(y-c*dx/h-s*dy*dz/(l*h)),z+s*h/l)
 blue='#2345ad'
 paper='#faf9f5'
 g='<defs><pattern id="grid" width="19" height="19" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".76" fill="#63749b" stroke="none"/></pattern><radialGradient id="fade"><stop offset=".52" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient><mask id="mask"><rect width="528" height="358" fill="url(#fade)"/></mask></defs><rect width="528" height="358" mask="url(#mask)" fill="url(#grid)" stroke="none" opacity=".38"/>'
 g+='<g stroke-width=".88" stroke="#7385af" stroke-dasharray="3.8 5.5">'
 for p,q in [((4,246),(515,128)),((253,348),(336,13)),((105,42),(452,294))]:g+=path([p,q])
 g+='</g>'
 g+='<g color="#3a4a75">'+txt(512,118,'x',16)+txt(462,298,'y',16)+txt(349,21,'z',16)+'</g>'
 m=144;samples=17
 sections=[]
 for i in range(m):
  t=i*tau/m;q=(i+1.04)*tau/m
  ring=lambda t:[tube(t,j*pi/samples) for j in range(samples+1)]
  aa=ring(t);bb=ring(q)
  sections.append((f(t)[2],i,aa,bb))
 # Compose runs in depth order, adjoining contours share one continuous stroke.
 total=''
 for i in sorted(range(0,m,4),key=lambda i:f((i+2)*tau/m)[2]):
  fr=i*tau/m;to=(i+4.08)*tau/m
  ts=[fr+(to-fr)*k/12 for k in range(13)]
  us=[j*pi/24 for j in range(25)]
  pts=[tube(t,0) for t in ts]+[tube(to,u) for u in us]+[tube(t,pi) for t in reversed(ts)]+[tube(fr,u) for u in reversed(us)]
  total+=path(pts,'stroke="none" fill="'+paper+'"',True)
  for j in range(22):
   u=j*pi/21
   size=1.23 if j in (0,21) else .58+.49*(1-sin(u))+.15*sin(fr*3+u)
   total+=path([tube(t,u) for t in ts[::2]],'stroke-width="%.2f"'%size)
  for j in range(4):
   total+=path([tube((i+j)*tau/m,u) for u in us],'stroke-width=".91"')
 guides=''
 for (x,y),letter,sg in [((77,230),'',-1),((492,133),'',1),((399,256),'',1)]:
  guides+=dot((x,y),3,blue,'stroke="none"')
 write('trefoil',528,358,g+total+guides,blue)
knot()
def panel(n,s,ink):
 from editions import RELEASES
 if n not in RELEASES: return
 write(n,250,114,s,ink)
 # The home page uses the same geometry, with the distinguished nodes
 # and the intersection picked out in raspberry.
 pink='#d51a5c'
 themed=s.replace('fill="'+ink+'"','fill="'+pink+'" stroke="'+pink+'"')
 for tint in ('#f0f3fb','#f7ebe2','#f6f0ff'):
  themed=themed.replace(tint,'#ffffff')
 themed=themed.replace('<pattern width=',f'<pattern stroke="{pink}" width=')
 write('ada-'+n,250,114,themed,'#181441')
def coords(c,r,number,phase=0):
 return [(c[0]+r*cos(phase+k*tau/number),c[1]+r*sin(phase+k*tau/number)) for k in range(number)]
# A Boolean lattice on three generators
ink='#2248aa'
g='<circle cx="125" cy="57" r="50" opacity=".34" stroke-dasharray="2 4"/>'
levels=[[(125,11)],[(83,42),(125,42),(167,42)],[(83,72),(125,72),(167,72)],[(125,103)]]
for i in range(3):
 for j,v in enumerate(levels[i]):
  for k,t in enumerate(levels[i+1]):
   if i!=1 or j!=2-k:g+=path([v,t],'stroke-width="1.25"')
for i,level in enumerate(levels):
 for k,v in enumerate(level):g+=dot(v,3.7,ink if i==0 or i==3 or k==1 else '#f0f3fb','stroke-width="1.5"')
g+=txt(145,15,'⊤',13)+txt(144,106,'⊥',13)
panel('logic',g,ink)
ink='#216454'
g='<defs><clipPath id="lens"><circle cx="142" cy="57" r="38"/></clipPath><pattern width="4" height="4" patternUnits="userSpaceOnUse" id="h"><path d="M0 4L4 0" stroke-width="1.1"/></pattern></defs>'
g+='<ellipse cx="125" cy="57" rx="86" ry="49" stroke-width="1.1" stroke-dasharray="3 4"/>'
g+='<circle cx="108" cy="57" r="38" fill="url(#h)" clip-path="url(#lens)" stroke="none"/><circle cx="108" cy="57" r="38" stroke-width="1.4"/><circle cx="142" cy="57" r="38" stroke-width="1.4"/>'
g+=txt(89,61,'A',15)+txt(160,61,'B',15)+txt(197,22,'U',14)
panel('universe',g,ink)
ink='#994825'
p=[(71,33),(137,33),(71,93),(137,93),(111,13),(177,13),(111,73),(177,73)]
g='<defs><marker id="m" viewBox="0 0 7 7" markerWidth="6" markerHeight="6" refX="6" refY="3.5" orient="auto"><path d="M0 0L6 3.5L0 7" stroke-width="1.2"/></marker></defs>'
for i in [6,4,0,1,2,3,5,7]:
 for bit in (1,2,4):
  if i&bit:continue
  j=i+bit
  u,v=p[i];x,y=p[j];dx=x-u;dy=y-v;l=hypot(dx,dy)
  g+=path([(u+dx*6/l,v+dy*6/l),(x-dx*6/l,y-dy*6/l)],'stroke-width="1.16" marker-end="url(#m)"'+(' stroke-dasharray="3 3" opacity=".78"' if i==6 or j==6 else ''))
for i,(x,y) in enumerate(p):g+=dot((x,y),2.75,'#f7ebe2' if i in [1,2,6] else ink,'stroke-width="1.2"')
g+=txt(57,37,'A')+txt(193,17,'B')+txt(151,101,'D')+txt(57,102,'C')
panel('category',g,ink)
ink='#644388'
g=''
for k in range(3):
 cx=66+k*59;cy=42
 pts=[(cx,cy-31),(cx-19,cy),(cx+19,cy),(cx,cy+31)]
 g+=path([pts[0],pts[1],pts[3],pts[2]],'stroke-width="1.2"',True)
 g+=path([(cx,7),(cx,95)],'stroke-width=".82" stroke-dasharray="2.2 3.5"')
 for idx,q in enumerate(pts):
  if k and idx in [0,3]:g+=path([(q[0]-59,q[1]),q],'opacity=".5" stroke-dasharray="2 3"')
  g+=dot(q,3,ink if idx in [0,3] else '#f6f0ff','stroke-width="1.2"')
g+=path([(66,95),(184,95)],'stroke-width="1.2"')
for i,x in enumerate([66,125,184]):g+=dot((x,95),3,ink)+txt(x,111,'XYZ'[i],12)
panel('form',g,ink)

