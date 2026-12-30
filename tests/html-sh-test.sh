#!/bin/sh
# Draws Markdown with render/md.typ and the real Typst: a Markdown form and
# its HTML form give the same PNG, no mark shows as text, a block tag ends
# its paragraph, and on the row grid no form moves the lines under it. It
# also compiles the cases of render/extend.typ (extend-cases.typ).
# Usage: sh tests/html-sh-test.sh   (exit 0 when all pass; skips with no typst)
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/iui-html-test.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
pass=0
fail=0
ok() { pass=$((pass + 1)); }
bad() { fail=$((fail + 1)); echo "FAIL: $*"; }

command -v typst >/dev/null 2>&1 || { echo "html-sh-test: skipped (no typst)"; exit 0; }

# A doc JSON of one page for each argument (\n a new line; $PRE and $POST around it), at $tmp/<name>.json.
doc() { name=$1; shift; perl -e 'print "{\"base\": \"\", \"segments\": [", join(",", map { $_ = ($ENV{PRE} // "") . $_ . ($ENV{POST} // ""); s/\\n/\n/g; s/(["\\])/\\$1/g; s/\n/\\n/g; "\"$_\"" } @ARGV), "]}"' -- "$@" > "$tmp/$name.json"; }
inputs() {
  echo "--root / --package-path $here/render/packages --input theme=dark --input width=420 --input theme-dir=$here/render/themes/claude-code --input doc=$tmp/$1.json"
  [ "$2" = 0 ] || echo "--input row=$2 --input grid=1"
}
err() { grep -A4 '^error' "$tmp/err" | head -6; }

if typst compile --root "$here" --format png "$here/tests/extend-cases.typ" "$tmp/cases-{0p}.png" 2> "$tmp/err"; then ok; else bad "extend-cases.typ: $(err)"; fi

# Pairs: the Markdown form, then the HTML form.
set -- \
  '**x** y' '<b>x</b> y' \
  '*x* y' '<i>x</i> y' \
  '~~x~~ y' '<del>x</del> y' \
  '~~x~~ y' '<strike>x</strike> y' \
  '++x++ y' '<u>x</u> y' \
  '++x++ y' '<ins>x</ins> y' \
  '==x== y' '<mark>x</mark> y' \
  'x^2^ y' 'x<sup>2</sup> y' \
  'H~2~O' 'H<sub>2</sub>O' \
  '`a < b` y' '<code>a &lt; b</code> y' \
  '5. a\n6. b' '<ol start="5"><li>a</li><li>b</li></ol>' \
  '- [x] a\n- [ ] b' '<ul><li><input type="checkbox" checked> a</li><li><input type="checkbox"> b</li></ul>' \
  '| a | b |\n|:-:|--:|\n| 1 | 2 |' '<table><thead><tr><th align="center">a</th><th ALIGN="Right">b</th></tr></thead><tr><td align="center">1</td><td style="text-align: right">2</td></tr></table>' \
  '```js\nlet a = "<b>"\n\nlet c\n```' '<pre><code class="language-js">let a = "&lt;b&gt;"\n\nlet c\n</code></pre>' \
  'Term\n: One\n: Two' '<dl><dt>Term</dt><dd>One</dd><dd>Two</dd></dl>' \
  '## Title {#x}' '<h2 id="x">Title</h2>' \
  ':rocket: y' '&#x1F680; y' \
  '> [!NOTE]\n> x' '<blockquote>[!NOTE] x</blockquote>'
n=$(($# / 2))
doc pairs "$@"
for row in 0 13.2; do
  # shellcheck disable=SC2046
  if typst compile --format png --ppi 100 $(inputs pairs $row) "$here/render/md.typ" "$tmp/p$row-{0p}.png" 2> "$tmp/err"; then ok; else bad "pairs, row $row: $(err)"; continue; fi
  i=1
  while [ $i -le $n ]; do
    # Off the grid the first page has another top margin.
    a=$(printf '%02d' $((2 * i - 1)))
    b=$(printf '%02d' $((2 * i)))
    if [ $row = 0 ] && [ $i = 1 ]; then i=2; continue; fi
    if cmp -s "$tmp/p$row-$a.png" "$tmp/p$row-$b.png"; then ok; else bad "row $row: page $a (Markdown) and page $b (HTML) are not the same"; fi
    i=$((i + 1))
  done
done

# The probe's words of doc $1, row $2: "word@row" (rows from the first word).
words() {
  # shellcheck disable=SC2046
  typst query $(inputs "$1" "$2") --input probe=1 "$here/render/md.typ" '<mdpos>' --field value 2>/dev/null |
    perl -MJSON::PP -e 'local $/; my @w = grep { $_->{k} eq "w" } @{decode_json(<STDIN>)}; my $r = $ARGV[0] || 1; print join(" ", map { my $y = sprintf("%.2f", ($_->{y} - $w[0]{y}) / $r); $y =~ s/\.?0+$//; ($_->{t} =~ s/\x{200d}//gr) . "@" . ($y || 0) } @w), "\n"' "$2"
}
is() { if [ "$1" = "$2" ]; then ok; else bad "$3: got '$1', want '$2'"; fi; }

# A block tag ends its paragraph, with a gap of one row.
for tag in p div center pre details; do
  doc "t-$tag" "<$tag>A</$tag>\n\nB"
  case $(words "t-$tag" 13.2) in A@0\ B@[2-9]|B@0) ok ;; *) bad "<$tag> does not end its paragraph: $(words "t-$tag" 13.2)" ;; esac
done
doc details '<details><summary>Sum</summary>Body</details>\n\nNext'
is "$(words details 13.2)" 'Sum@0 Body@2 Next@4' 'details'
doc alert '> [!WARNING]\n> Text\n>\n> - item\n\nNext'
is "$(words alert 13.2)" 'Warning@0 Text@1 -@3 item@3 Next@5' 'an alert'
doc plain '> [!OTHER]\n> Text'
is "$(words plain 13.2)" '[!OTHER]@0 Text@0' 'a quote that is no alert'

# On the grid the last line of each page is on a row, whatever is above it.
set -- "$@" '<small>a</small> <big>b</big>' '<span style="font-size: 3em">a</span>' '> [!TIP]\n> a' '> [!IMPORTANT]\n> a' '> [!CAUTION]\n> a' 'a[^1]\n\n[^1]: n'
pages=$#
PRE='First.\n\n' POST='\n\nLast.'
export PRE POST
doc grid "$@"
for row in 13.2 12.4 11.6331; do
  # shellcheck disable=SC2046
  typst query $(inputs grid $row) --input probe=1 "$here/render/md.typ" '<mdpos>' --field value > "$tmp/marks" 2>/dev/null
  off=$(perl -MJSON::PP -e 'local $/; my %p; push @{$p{$_->{p}}}, $_ for grep { $_->{k} eq "w" } @{decode_json(<STDIN>)};
    print "pages: ", scalar keys %p, "\n" if keys %p != $ARGV[1];
    for my $p (sort { $a <=> $b } keys %p) { my ($l) = grep { $_->{t} eq "Last." } @{$p{$p}}; my $d = ($l->{y} - $p{$p}[0]{y}) / $ARGV[0]; my $o = abs($d - sprintf("%.0f", $d)); printf "page %d: %.3f row\n", $p, $o if $o > 0.005 }' $row $pages < "$tmp/marks")
  if [ -z "$off" ]; then ok; else bad "row $row: lines off the grid under a form: $off"; fi
done
echo "html-sh-test: $pass passed, $fail failed"
[ "$fail" = 0 ]
