#!/bin/sh
# The probe (a copy's words) of long texts with the real Typst: each word of
# a text of 750 and 3,000 words comes, in order, and the paragraph mark of an
# alert stays before its text (issue #5).
# Usage: sh tests/long-sh-test.sh   (exit 0 when all pass; skips with no typst)
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/iui-long-test.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
command -v typst >/dev/null 2>&1 || { echo "long-sh-test: skipped (no typst)"; exit 0; }

# one NAME WORDS BEFORE AFTER ROW: the marks of BEFORE, w1 ... wN, AFTER; its line in $tmp/<name>-<row>.out.
one() {
  f=$tmp/$1-$5
  perl -e 'my ($n, $a, $b) = @ARGV; my $t = $a . join(" ", map { "w$_" } 1 .. $n) . $b; $t =~ s/\\n/\n/g; $t =~ s/\n/\\n/g; print "{\"base\": \"\", \"segments\": [\"$t\"]}"' "$2" "$3" "$4" > "$f.json"
  set -- "$1" "$2" "$5" $([ "$5" = 0 ] || echo "--input row=$5 --input grid=1")
  name=$1 n=$2 row=$3
  shift 3
  typst query --root / --package-path "$here/render/packages" --input theme=dark --input width=560 --input theme-dir="$here/render/themes/claude-code" \
    --input doc="$f.json" "$@" --input probe=1 "$here/render/md.typ" '<mdpos>' --field value > "$f.marks" 2> "$f.err" \
    || { echo "FAIL: $name, $n words, row $row: $(grep '^error' "$f.err" | head -1)" > "$f.out"; return; }
  perl -MJSON::PP -e 'my ($n, $what) = @ARGV; local $/; my @m = @{decode_json(<STDIN>)};
    # A code line is one mark with its text.
    my @w = grep { /^w\d+$/ } map { $_->{k} eq "w" ? $_->{t} : $_->{k} eq "c" ? split(" ", $_->{t}) : () } @m;
    my $bad = join(" ", @w) eq join(" ", map { "w$_" } 1 .. $n) ? "" : scalar(@w) . " words, or not in order";
    if ($what =~ /^alert/) { my ($i) = grep { ($m[$_]{t} // "") eq "w1" } 0 .. $#m; $bad ||= "the paragraph mark is not before its text" if ($m[$i - 1]{kind} // "") ne "par" }
    print $bad ? "FAIL: $what: $bad\n" : "ok\n"' "$n" "$name, $n words, row $row" < "$f.marks" > "$f.out"
}
for row in 0 13.2; do
  one prose 750 '' '' $row &
  one prose3000 3000 '' '' $row &
  one code 750 '```\n' '\n```' $row &
  one inline 750 '`' '`' $row &
  one bold 750 '**' '**' $row &
  one cell 750 '| a |\n|---|\n| ' ' |' $row &
  one alert 750 '> [!NOTE]\n> ' '' $row &
done
wait
grep -h '^FAIL' "$tmp"/*.out
pass=$(cat "$tmp"/*.out | grep -c '^ok$')
fail=$((14 - pass))
echo "long-sh-test: $pass passed, $fail failed"
[ "$fail" = 0 ]
