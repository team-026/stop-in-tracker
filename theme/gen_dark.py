"""Generate dark overrides for every hard-coded light colour in the app CSS, scoped to html.glass."""
import re, sys, colorsys, tinycss2
src = open(sys.argv[1]).read()
blocks = [m.group(1) for m in re.finditer(r'<style[^>]*>(.*?)</style>', src, re.S)]
extra = [open(f).read() for f in sys.argv[3:]]  # e.g. css pulled from shims
css = '\n'.join(blocks[1:] + extra)  # skip localBar block 0

HEX = re.compile(r'#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b')
RGB = re.compile(r'rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)')
NAMED = {'white': (255,255,255,1), '#fff': None}

def parse(tok):
    m = HEX.fullmatch(tok)
    if m:
        h = m.group(1)
        if len(h) in (3,4): h = ''.join(c*2 for c in h)
        a = int(h[6:8],16)/255 if len(h)==8 else 1
        return int(h[0:2],16), int(h[2:4],16), int(h[4:6],16), a
    m = RGB.fullmatch(tok)
    if m:
        a = m.group(4); a = 1 if a is None else (float(a[:-1])/100 if a.endswith('%') else float(a))
        return float(m.group(1)), float(m.group(2)), float(m.group(3)), a
    if tok == 'white': return 255,255,255,1
    return None

def hls(c):
    return colorsys.rgb_to_hls(c[0]/255, c[1]/255, c[2]/255)
def out(h, l, s, a=1):
    r,g,b = colorsys.hls_to_rgb(h, l, s)
    return f'rgba({round(r*255)},{round(g*255)},{round(b*255)},{a:.2f})' if a < 1 else '#%02x%02x%02x' % (round(r*255), round(g*255), round(b*255))

def map_color(c, role):
    h, l, s = hls(c); a = c[3]
    neutral = s < .18 or (l > .9 and s < .35)
    if role == 'bg':
        if a < .5: return None
        if l > .6:
            if neutral: return f'rgba(255,255,255,{.04 + (l-.6)*.16:.3f})'
            return out(h, .55, min(s, .8), .2)
        return None
    if role == 'fg':
        if a < .5: return None
        if l < .5:
            if neutral: return out(.58, .97 - l*.38, .14)
            return out(h, max(.7, 1-l), min(s, .85))
        return None
    if role == 'border':
        if l > .6:
            return 'rgba(255,255,255,.14)' if neutral else out(h, .62, min(s,.75), .5)
        if l < .25 and neutral: return 'rgba(255,255,255,.3)'
        return None

ROLE = {'background':'bg','background-color':'bg','background-image':'bg','color':'fg','fill':'fg',
        'outline':'border','outline-color':'border','accent-color':None}
def radius(v):
    def r(m):
        n=float(m.group(1))
        if n>=100: return '10px'
        if n>=18: return '12px'
        if n>=12: return '10px'
        if n>=9: return '8px'
        return m.group(0)
    nv=re.sub(r'(\d+(?:\.\d+)?)px',r,v)
    return nv if nv!=v else None
def role_of(p):
    if p in ROLE: return ROLE[p]
    if p.startswith('border') and 'radius' not in p and 'width' not in p and 'style' not in p and 'collapse' not in p and 'spacing' not in p: return 'border'
    return None

TOK = re.compile(r'#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\bwhite\b')
def conv(val, role):
    changed = False
    def rep(m):
        nonlocal changed
        c = parse(m.group(0))
        if not c: return m.group(0)
        n = map_color(c, role)
        if n is None: return m.group(0)
        changed = True; return n
    if 'url(' in val: return None
    v = TOK.sub(rep, val)
    return v if changed else None

def scope(sel, pre=':where(html.glass.gdark)'):
    parts, depth, cur = [], 0, ''
    for ch in sel:
        if ch in '([': depth += 1
        if ch in ')]': depth -= 1
        if ch == ',' and depth == 0: parts.append(cur); cur = ''
        else: cur += ch
    parts.append(cur)
    res = []
    for p in parts:
        p = p.strip()
        if not p: continue
        if p.startswith(':root'): p = pre + p[5:]
        elif re.match(r'html\b', p): p = pre + p[4:]
        else: p = pre + ' ' + p
        res.append(p)
    return ','.join(res)

lines = []
FONT = "'Plus Jakarta Sans',Inter"
UNSET = set()
SKIP = {'button,.btn','button:hover,.btn:hover','button','.btn','input,select,textarea','input:focus,select:focus,textarea:focus'}
def walk(rules, indent=''):
    for r in rules:
        if r.type == 'qualified-rule':
            sel = tinycss2.serialize(r.prelude).strip()
            if ':root' in sel and sel.startswith(':root') and '[' not in sel and ' ' not in sel: pass
            decls = tinycss2.parse_declaration_list(r.content, skip_whitespace=True, skip_comments=True)
            outd = []; com = []
            raw = tinycss2.serialize(r.content)
            if re.search(r'(^|;|\{)\s*all\s*:\s*unset', raw): UNSET.add(sel)
            if sel.strip() in SKIP: continue
            floating = bool(re.search(r'position\s*:\s*(absolute|fixed)', raw))
            for d in decls:
                if d.type != 'declaration': continue
                if d.lower_name.endswith('radius') or d.lower_name=='--r':
                    v = radius(tinycss2.serialize(d.value).strip())
                    if v: com.append(f'{d.lower_name}:{v}' + ('!important' if d.important else ''))
                    continue
                if d.lower_name in ('font','font-family'):
                    fv = tinycss2.serialize(d.value).strip()
                    if re.search(r'\bInter\b', fv) and 'Jakarta' not in fv:
                        com.append(f'{d.lower_name}:' + re.sub(r'\bInter\b', FONT, fv, count=1) + ('!important' if d.important else ''))
                    continue
                ro = role_of(d.lower_name)
                if not ro: continue
                v = conv(tinycss2.serialize(d.value).strip(), ro)
                if v and floating and ro == 'bg' and 'rgba(255,255,255,' in v: v = re.sub(r'rgba\(255,255,255,[\d.]+\)', 'rgba(27,34,44,.97)', v)
                if v and ':hover' in sel and ro == 'bg': v = re.sub(r'rgba\(255,255,255,([\d.]+)\)', lambda m: f'rgba(255,255,255,{float(m.group(1))+.07:.3f})', v)
                if v: outd.append(f'{d.lower_name}:{v}' + ('!important' if d.important else ''))
            if com: lines.append(indent + scope(sel, ':where(html.glass)') + '{' + ';'.join(com) + '}')
            if outd: lines.append(indent + scope(sel) + '{' + ';'.join(outd) + '}')
        elif r.type == 'at-rule' and r.lower_at_keyword in ('media', 'supports') and r.content:
            n = len(lines)
            walk(tinycss2.parse_rule_list(r.content, skip_whitespace=True, skip_comments=True), indent)
            if len(lines) > n:
                inner = lines[n:]; del lines[n:]
                lines.append('@' + r.lower_at_keyword + ' ' + tinycss2.serialize(r.prelude).strip() + '{' + ''.join(inner) + '}')
walk(tinycss2.parse_stylesheet(css, skip_whitespace=True, skip_comments=True))
open(sys.argv[2], 'w').write('/* auto dark map of hard-coded light colours */\n' + '\n'.join(lines) + '\n')
print(len(lines), 'rules')
open(sys.argv[2]+'.unset','w').write(','.join(sorted(x for x in UNSET if 'button' in x or '.' in x)))
