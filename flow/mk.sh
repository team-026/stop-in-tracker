# Build flow/flow-all.css and flow/flow.js. Run from the repo root:  bash flow/mk.sh  (needs: pip install tinycss2)
set -e
SRC=${1:-/mnt/project-files/stop-in-tracker/stop-in-tracker-local.html}
# read only the app's own styles: the local copy also carries this design between FLOW markers
T=$(mktemp)
python3 -I -c 'import re,sys;open(sys.argv[2],"w").write(re.sub(r"<!--FLOW-->.*?<!--/FLOW-->","",open(sys.argv[1]).read(),flags=re.S))' "$SRC" "$T"
python3 -I theme/gen_dark.py "$T" flow/auto-dark.css >/dev/null
U=$(cat flow/auto-dark.css.unset)
{ grep -v "^:where(html.glass) \|^@media[^{]*{:where(html.glass) " flow/auto-dark.css; cat flow/backgrounds.css; sed "s|__UNSET__|$U|g" flow/flow.css; } > flow/flow-all.css
cat flow/flow.head.js flow/inline.part.js flow/bgs.part.js flow/flow.body.js > flow/flow.js
rm -f flow/auto-dark.css flow/auto-dark.css.unset
node --check flow/flow.js; wc -c flow/flow-all.css flow/flow.js
