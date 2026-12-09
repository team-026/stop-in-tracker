# Regenerate theme/glass-all.css from the app source. Run from the repo root:  bash theme/mk.sh  (needs: pip install tinycss2)
set -e
SRC=${1:-/mnt/project-files/stop-in-tracker/stop-in-tracker-local.html}
python3 -I theme/gen_dark.py "$SRC" theme/auto-dark.css >/dev/null
U=$(cat theme/auto-dark.css.unset)
{ cat theme/auto-dark.css; sed "s|__UNSET__|$U|g" theme/glass-dark.css theme/glass-light.css; } > theme/glass-all.css
rm -f theme/auto-dark.css theme/auto-dark.css.unset
