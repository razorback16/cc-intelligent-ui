#!/bin/sh
# Draws Markdown with render/md.typ and the real Typst, as SVG, and looks at
# the colours in it: with `term-colors`, the claude-code theme takes the
# terminal's colours where Claude Code does (its text, bold text, links and
# code); without it, or in a theme with no `terminal` part, nothing changes.
# Usage: sh tests/colors-sh-test.sh   (exit 0 when all pass; skips with no typst)
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/iui-colors-test.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
pass=0
fail=0
ok() { pass=$((pass + 1)); }
bad() { fail=$((fail + 1)); echo "FAIL: $*"; }

command -v typst >/dev/null 2>&1 || { echo "colors-sh-test: skipped (no typst)"; exit 0; }

# doc NAME TEXT: a doc JSON of one page (\n a new line).
doc() { perl -e '$_ = $ARGV[0]; s/\\n/\n/g; s/(["\\])/\\$1/g; s/\n/\\n/g; print "{\"base\": \"\", \"segments\": [\"$_\"]}"' -- "$2" > "$tmp/$1.json"; }
# draw OUT DOC THEME MODE [COLORS]: the colours of the drawing, one a line, in $tmp/OUT.
draw() {
  typst compile --root / --package-path "$here/render/packages" --format svg --input theme="$4" --input width=420 --input theme-dir="$here/render/themes/$3" \
    --input doc="$tmp/$2.json" ${5:+--input "term-colors=$5"} "$here/render/md.typ" "$tmp/$1.svg" 2> "$tmp/err" || { bad "$1: $(grep -A4 '^error' "$tmp/err" | head -6)"; return; }
  grep -oE '(fill|stroke)="#[0-9a-f]{6,8}"' "$tmp/$1.svg" | grep -oE '#[0-9a-f]+' | sort -u > "$tmp/$1"
}
has() { for c in $2; do if grep -qx "$c" "$tmp/$1"; then ok; else bad "$1: no $c ($(tr '\n' ' ' < "$tmp/$1"))"; fi; done; }
hasnt() { for c in $2; do if grep -qx "$c" "$tmp/$1"; then bad "$1: $c is there"; else ok; fi; done; }

# Each ANSI colour is another one, so a wrong name shows.
term='{"foreground":"#c4c4c4","background":"#202020","red":"#aa0001","green":"#00aa02","yellow":"#aaaa03","blue":"#0000a4","cyan":"#00aaa6","bright-black":"#777708","bright-blue":"#5555fc"}'
code='```js\n// note\nconst a = "s" + 42\nfunction call() { return parseInt(b) }\n```\n\n```python\n@deco\ndef f(): pass\n```'
doc text 'Plain **bold** [link](https://example.com)\n\n# Title\n\n> quote'
doc code "$code"

draw plain-dark text claude-code dark
has plain-dark '#ffffff #3b8eea'
draw text-dark text claude-code dark "$term"
has text-dark '#c4c4c4 #5555fc #727272'
hasnt text-dark '#ffffff #3b8eea #0000a4'
draw text-light text claude-code light "$term"
has text-light '#c4c4c4 #0000a4'
hasnt text-light '#000000 #0451a5 #5555fc'

draw plain-code code claude-code dark
has plain-code '#3b8eea #cd3131 #0dbc79 #e5e510 #666666'
draw code-dark code claude-code dark "$term"
has code-dark '#c4c4c4 #5555fc #aa0001 #00aa02 #aaaa03 #777708'
hasnt code-dark '#ffffff #3b8eea #cd3131 #0dbc79 #e5e510 #666666'
draw code-light code claude-code light "$term"
has code-light '#0000a4 #aa0001 #00aa02 #aaaa03'
hasnt code-light '#0451a5 #cd3131 #107c10 #949800'

# Bold text with a colour of its own: the text and the title, not a bold link.
bold='{"foreground":"#c4c4c4","background":"#202020","bold":"#fafafb","bright-blue":"#5555fc"}'
draw bold-dark text claude-code dark "$bold"
has bold-dark '#c4c4c4 #fafafb #5555fc'
doc boldlink 'x **[link](https://example.com)**'
draw boldlink boldlink claude-code dark "$bold"
hasnt boldlink '#fafafb'
doc title '# Title'
draw title title claude-code dark "$bold"
has title '#fafafb'
hasnt title '#c4c4c4'
# A table header stays in the text's colour, as in Claude Code.
doc table '| Head | B |\n|---|---|\n| cell | 2 |'
draw table table claude-code dark "$bold"
has table '#c4c4c4'
hasnt table '#fafafb'
# So do the table's borders.
hasnt table '#888888 #ffffff'
draw table-light table claude-code light
has table-light '#000000'
hasnt table-light '#8a8a8a'
# The words of a language as Claude Code draws them, each with only the text's colour beside it.
code_is() { doc one "\`\`\`$1\n$2\n\`\`\`"; draw one one claude-code "$3" "$term"; has one "$4"; hasnt one "$5"; }
code_is js 'parseInt(a)' dark '#00aaa6' '#aaaa03 #5555fc'
code_is js 'a.go(b)' dark '#aaaa03' '#00aaa6'
code_is js 'new Map()' light '#0000a4' '#00aaa6'
code_is rust 'let a = b' dark '#5555fc' '#00aaa6'
code_is rust 'let a = b' light '#0000a4' '#00aaa6'
code_is python 'np.zeros(a)' dark '#c4c4c4' '#aaaa03'
code_is python 'len(a)' dark '#00aaa6' '#aaaa03'
code_is bash 'npm test' dark '#c4c4c4' '#aaaa03'
code_is ts 'type User = string' dark '#5555fc #00aaa6' '#aaaa03'
# A colour that is not known keeps the theme's.
draw some code claude-code dark '{"foreground":"#c4c4c4"}'
has some '#c4c4c4 #3b8eea #cd3131'

# Another theme: the same drawing with and without the terminal's colours.
draw vs-plain code vscode dark
draw vs-term code vscode dark "$term"
if cmp -s "$tmp/vs-plain.svg" "$tmp/vs-term.svg"; then ok; else bad "the vscode theme changes with term-colors"; fi

# ==highlight==: 30% of the theme's yellow with the background (the
# terminal's when known), opaque, or the theme's own `highlight`.
doc mark 'a ==marked== word'
draw mark-default mark claude-code dark
has mark-default '#523e16'
hasnt mark-default '#fffd11a1'
draw mark-term mark claude-code dark "$term"
has mark-term '#534018'
mkdir "$tmp/own"
echo '{"dark": {"highlight": "#123456"}}' > "$tmp/own/theme.json"
typst compile --root / --package-path "$here/render/packages" --format svg --input theme=dark --input width=420 --input theme-dir="$tmp/own" \
  --input doc="$tmp/mark.json" "$here/render/md.typ" "$tmp/own.svg" 2> "$tmp/err" || bad "mark-own: $(head -6 "$tmp/err")"
if grep -q 'fill="#123456"' "$tmp/own.svg"; then ok; else bad "mark-own: no #123456"; fi

echo "colors-sh-test: $pass passed, $fail failed"
[ "$fail" = 0 ]
