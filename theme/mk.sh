cd /home/user/tools && python3 -I gen_dark.py "$1" auto-dark.css >/dev/null && U=$(cat auto-dark.css.unset) && { cat auto-dark.css; sed "s|__UNSET__|$U|g" glass-hand.css; } > glass-all.css
