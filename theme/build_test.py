"""Test page: app UI from the local HTML, fake sample data, own localStorage key, free CARTO tiles, optional glass CSS."""
import json, re, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sample_data import SEED
src, out = sys.argv[1], sys.argv[2]
css = open(sys.argv[3]).read() if len(sys.argv) > 3 else ''
s = open(src).read()
i = s.index('window.__SEED__='); j = i + len('window.__SEED__=')
_, end = json.JSONDecoder().raw_decode(s, j); assert s[end] == ';'
s = s[:i] + 'window.__SEED__=' + json.dumps(SEED, ensure_ascii=False) + ';' + s[end+1:]
assert s.count("var KEY='stopInTracker.localData.v1'") == 1
s = s.replace("var KEY='stopInTracker.localData.v1'", "var KEY='stopInTracker.glassTest.v1'")
m = re.search(r"const MBX='pk\.[^']+';", s); s = s.replace(m.group(0), "const MBX='';")
s = s.replace("function addrSuggest(inp){if(!inp)return;", "function addrSuggest(inp){if(!inp||!MBX)return;")
a = s.index("const mb=id=>L.tileLayer('https://api.mapbox.com"); b = s.index("let lerr=0", a)
print(s[a:b][:1500], file=sys.stderr) if os.environ.get('SHOWMAP') else None
s = s[:a] + """const cv=id=>L.tileLayer('https://{s}.basemaps.cartocdn.com/'+id+'/{z}/{x}/{y}{r}.png',{subdomains:'abcd',maxZoom:20,attribution:OSMA+' &copy; CARTO'});
const street=cv('rastertiles/voyager'),light=cv('light_all'),dark=cv('dark_all');
const bases={'Streets':street,'Light':light,'Dark':dark};street.addTo(map);
L.control.layers(bases,null,{position:'topright',collapsed:true}).addTo(map);
""" + s[b:]
s = s.replace('<title>Stop-In Tracker (local)</title>', '<title>Stop-In Tracker (style test)</title>')
if css:
    js = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'glass.js')).read()
    tg = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'toggle.js')).read()
    k = s.rindex('</body>'); s = s[:k] + '<style id="glassTheme">' + css + '</style><script>' + js + '</script><script>' + tg + '</script>' + s[k:]
for bad in ['pk.eyJ', 'craghh', 'sb_publishable', 'stephensons.ca', 'Branthaven', 'Ingenuity', 'Eurowood', 'Remington Homes', 'EllisDon', 'Trendle', 'Mattamy', 'Penalta']:
    assert bad.lower() not in s.lower(), bad
open(out, 'w').write(s); print(out, len(s))
