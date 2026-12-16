from pathlib import Path as P
from architecture import building
import base64,re
def data(path):return base64.b64encode(P(path).read_bytes()).decode()
n=P('node_modules')
src=P("concept.html").read_text()
licenses=''
for font in ('manrope','space-grotesk'):
 f=n/'@fontsource-variable'/font
 src=src.replace('@'+font+'@',data(f/'files'/f'{font}-latin-wght-normal.woff2'))
 licenses+=(f/'LICENSE').read_text()+'\n'
licenses+=(n/'lucide-static/LICENSE').read_text()
src=src.replace('@logo@',data(P(__file__).resolve().parents[3] / 'logo.png'))
def icon(m):
 name=m[1]
 if not (n/'lucide-static/icons'/f'{name}.svg').exists():return m[0]
 a=(n/'lucide-static/icons'/f'{name}.svg').read_text()
 return '<svg class="ic" aria-hidden="true" viewBox="0 0 24 24">'+a[a.index('>',a.index('<svg'))+1:].replace(chr(10),' ')
src=re.sub(r'\[([a-z0-9-]+)\]',icon,src)
src=src.replace('@villa@',building().replace('<svg viewBox','<symbol id="villa" viewBox').replace('</svg>','</symbol>'))
src=src.replace('@home@','<svg aria-hidden="true" class="villa" viewBox="0 0 700 505"><use href="#villa"/></svg>')
src=src.replace('@brand@','<a class="brand" href="#accueil" aria-label="BatiPilot, accueil"><span class="bird"></span>Bati<span>Pilot</span></a>')
src=src.replace('<!--licenses-->','<!--\n'+licenses.replace('--','—')+'\n-->')
for name in ['index1440','index390','app1440','app390']:src=src.replace('@'+name+'@',data(name+'.png'))
P('concept-final.html').write_text(src)
