#!/bin/sh
# Draws tables with render/md.typ and the real Typst, at widths where they do
# not fit, and looks at the word marks of the probe: no word runs over the
# next column (or the page's edge), a word is cut only when the longest words
# do not fit side by side, and the probe has the size of the picture (a
# copy uses its marks).
# Usage: sh tests/table-sh-test.sh   (exit 0 when all pass; skips with no typst)
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/iui-table-test.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
pass=0
fail=0
ok() { pass=$((pass + 1)); }
bad() { fail=$((fail + 1)); echo "FAIL: $*"; }

command -v typst >/dev/null 2>&1 || { echo "table-sh-test: skipped (no typst)"; exit 0; }

# doc NAME: a doc JSON of one page from the Markdown on stdin.
doc() { perl -e 'local $/; $_ = <STDIN>; s/(["\\])/\\$1/g; s/\n/\\n/g; print "{\"base\": \"\", \"segments\": [\"$_\"]}"' > "$tmp/$1.json"; }
# check NAME WIDTH GRID CUT THEME: CUT is whole (no word cut) or cut (some are).
check() {
  n="$1 $2 grid=$3 $5"
  set -- "$1" "$4" --root / --package-path "$here/render/packages" --input theme=dark --input width="$2" --input top=4 --input code=0.9 \
    --input theme-dir="$here/render/themes/$5" --input doc="$tmp/$1.json" --input row=14.5 --input term-font="DejaVu Sans Mono" $([ "$3" = 0 ] || echo "--input grid=1") --input edge="$2"
  want=$2; shift 2
  typst query "$@" --input probe=1 "$here/render/md.typ" '<mdpos>' --field value > "$tmp/marks" 2> "$tmp/err" || { bad "$n: $(grep -A3 '^error' "$tmp/err" | head -4)"; return; }
  got=$(perl -MJSON::PP -e 'local $/; my $m = decode_json(<STDIN>); my (@over, $cut, @c); my $edge = $ARGV[0];
    for my $i (0 .. $#$m) { push @c, $i if $m->[$i]{k} eq "b" && ($m->[$i]{kind} // "") eq "cell" }
    for my $q (0 .. $#c) { my $c = $m->[$c[$q]]; my $n = $q < $#c ? $m->[$c[$q + 1]] : undef;
      my $end = $n && $n->{cx} == $c->{cx} + 1 ? $n->{x} : $edge;
      for (my $j = $c[$q] + 1; $j < @$m && !($m->[$j]{k} eq "b" && $m->[$j]{kind} ne "par"); $j++) { my $w = $m->[$j]; next if $w->{k} ne "w";
        $cut = 1 if $w->{g} && $w->{t} =~ /^[a-z]$/i; push @over, $w->{t} if $w->{x} + $w->{w} > $end + 0.6 } }
    print @over ? "over: @over[0 .. ($#over > 3 ? 3 : $#over)]" : @c ? $cut ? "cut" : "whole" : "no cells"' "$(printf '%s\n' "$@" | sed -n 's/^edge=//p')" < "$tmp/marks")
  if [ "$got" = "$want" ]; then ok; else bad "$n: $got, not $want"; fi
  for p in 0 1; do typst compile "$@" --input probe=$p --format svg "$here/render/md.typ" "$tmp/$p.svg" 2> /dev/null; grep -oE -m1 'viewBox="[^"]*"' "$tmp/$p.svg" > "$tmp/$p.size"; done
  if [ -s "$tmp/0.size" ] && cmp -s "$tmp/0.size" "$tmp/1.size"; then ok; else bad "$n: the probe is $(cat "$tmp/1.size"), the picture $(cat "$tmp/0.size")"; fi
}

# same NAME WIDTH GRID THEME: a table whose words fit has the columns that Typst gives it.
mkdir "$tmp/plain"
cp -R "$here/render" "$tmp/plain/"
sed 's/{ fit-table(it) }/{ it }/' "$here/render/md.typ" > "$tmp/plain/render/md.typ"
same() {
  for r in "$here" "$tmp/plain"; do
    typst compile --root / --package-path "$r/render/packages" --input theme=dark --input width="$2" --input theme-dir="$r/render/themes/$4" --input doc="$tmp/$1.json" --input row=14.5 \
      $([ "$3" = 0 ] || echo "--input grid=1") --format svg "$r/render/md.typ" "$tmp/$(basename "$r").same.svg" 2> /dev/null || echo "$r" > "$tmp/$(basename "$r").same.svg"
  done
  if cmp -s "$tmp/$(basename "$here").same.svg" "$tmp/plain.same.svg"; then ok; else bad "$1 $2 grid=$3 $4: not as Typst draws it"; fi
}
if cmp -s "$here/render/md.typ" "$tmp/plain/render/md.typ"; then bad "no fit-table in md.typ"; fi

doc long <<'MD'
| setting | what it does | default | notes |
|---|---|---|---|
| terminalRender | Chooses whether diagrams are drawn as box art or as real pictures in the terminal | unicode | Pictures need a terminal with the kitty graphics protocol |
| max_columns | Widest a picture may be, in terminal cells, always kept inside the pane | 120 | Narrow panes shrink the picture rather than clipping it |
MD
# A line does not break before a digit, so a date is one word.
doc dates <<'MD'
| day | file | what changed |
|---|---|---|
| 2026-12-30-18-05-59 | `lib/a.ts` | The colours are read from each terminal that we know, and more words here to fill |
| 2026-12-31-18-05-59 | `lib/b.ts` | Another long line of text that needs the room of the table and then some more |
MD
doc cjk <<'MD'
| 名前 | 説明 | defaultValue | メモ |
|---|---|---|---|
| terminalRender | 図を端末の中で本当の絵として描くかどうかを選びます | unicode | 端末がグラフィックに対応している必要があります |
MD
doc names <<'MD'
| InternationalizationService | ConfigurationManager | `AuthenticationProvider` |
|---|:-:|--:|
| applicationContext | **getUserPreferences** | [refreshTokenHandler](https://example.com) |
MD
doc html <<'MD'
<table><tr><th>setting</th><th>what it does</th><th>notes</th></tr><tr><td>terminalRenderer</td><td>Chooses whether diagrams are drawn as box art or as real pictures</td><td>Pictures need a terminal with the kitty graphics protocol</td></tr></table>
MD
doc quoted <<'MD'
> | setting | what it does | default | notes |
> |---|---|---|---|
> | terminalRender | Chooses whether diagrams are drawn as box art | unicode | Pictures need a terminal with graphics |
MD
# Inline code with spaces between is not one word, and one of 30+ characters breaks anywhere.
doc codes <<'MD'
| key | values |
|---|---|
| colours | `foreground`, `background`, `bold`, `black`, `red`, `green`, `yellow` and `bright-blue` |
| path | `~/.claude/cc-intelligent-ui/themes/mytheme/theme.json` and more words here |
MD

for grid in 0 1; do
  for theme in claude-code vscode; do
    check long 700 $grid whole $theme
    check long 344 $grid whole $theme
    check long 200 $grid cut $theme
    check dates 344 $grid whole $theme
    check cjk 344 $grid whole $theme
    same codes 260 $grid $theme
    same long 700 $grid $theme
    check names 240 $grid cut $theme
    check html 280 $grid whole $theme
    check quoted 370 $grid whole $theme
  done
done

echo "table-sh-test: $pass passed, $fail failed"
[ "$fail" = 0 ]
