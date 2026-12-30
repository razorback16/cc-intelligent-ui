// Markdown forms that cmarker does not parse, turned into HTML tags that
// md.typ draws (the text stays Markdown): ==x== <mark>, ++x++ <ins>, x^2^
// <sup>, H~2~O <sub>, :smile: its emoji, "Term" then ": definition" a
// definition list, and the {#id} of a heading dropped. Code, math, HTML
// tags, URLs and link targets stay as they are.

// The forms are only read when the text can have one.
#let any-form = regex("==|\\+\\+|\\^|~|:[a-z0-9_+-]+:|\\{#|(?m:^ {0,3}:[ \t])")
#let ascii-word = regex("^[A-Za-z0-9_]$")
#let word = regex("^[\\p{L}\\p{N}_]$")
#let fits(c, re) = c.match(re) != none
#let space(c) = c == "" or c.trim() == ""

// What inline() looks for, leftmost first: escapes, code, math, tags, link
// targets, footnotes and URLs (kept), then the forms.
#let token = regex(
  "\\\\[\\s\\S]|`+|\\$\\$[\\s\\S]+?\\$\\$|\\$[^\\s$](?:[^$\\n]*[^\\s$\\\\])?\\$|<[A-Za-z/!?][^<>]*>"
    + "|\\]\\([^()\\n]*(?:\\([^()\\n]*\\)[^()\\n]*)*\\)|\\]\\[[^\\]\\n]*\\]|\\[\\^[^\\]\\s]+\\]|(?:https?://|www\\.)[^\\s<>]+"
    + "|={2,}|\\+{2,}|~{2,}"
    + "|\\^[+\\-−(]?[\\p{L}\\p{N}][\\p{L}\\p{N}+\\-−=.,()]*\\^"
    + "|~[+\\-−(]?[\\p{L}\\p{N}][\\p{L}\\p{N}+\\-−=.,()]*~"
    + "|:[a-z0-9_+-]+:",
)
#let pairs = ("==": "mark", "++": "ins")
// A pair does not go over a new list item, heading or quote line.
#let new-block = regex("\\n[ \\t>]*(?:[-+*>]|#{1,6}|\\d{1,9}[.)])[ \\t]")

// Increments, not ++added text++: "++i instead of i++", "++n or n++".
#let increments(inner) = {
  let words = inner.split()
  words.len() > 1 and (words.first() == words.last() or words.first().len() == 1 or words.last().len() == 1)
}

// The forms of one paragraph's text; `table`: a pair stays in its cell.
#let inline(s, table: false) = {
  let out = ()
  let open = (:) // the open == or ++: its place in `out`
  let pos = 0
  while pos < s.len() {
    let rest = s.slice(pos)
    let m = rest.match(token)
    if m == none { out.push(rest); break }
    if m.start > 0 { out.push(rest.slice(0, m.start)) }
    let t = m.text
    let at = pos + m.start
    let end = at + t.len()
    let before = if at == 0 { "" } else { s.slice(0, at).clusters().last() }
    let after = if end == s.len() { "" } else { s.slice(end).clusters().first() }
    let new = t // what goes out; `none`: no form here, only its first character
    if t.starts-with("`") {
      // Code: to the next run of as many backticks.
      let close = s.slice(end).matches(regex("`+")).find(c => c.text.len() == t.len())
      if close != none { end += close.end; new = s.slice(at, end) }
    } else if t in pairs {
      let from = open.at(t, default: none)
      let inner = if from == none { "" } else { out.slice(from + 1).join("") }
      if from != none and inner != none and inner != "" and not space(before) and not fits(after, ascii-word) and not inner.contains(new-block) and not (table and inner.contains(regex("[|\\n]"))) and not (t == "++" and increments(inner)) {
        out.at(from) = "<" + pairs.at(t) + ">"
        new = "</" + pairs.at(t) + ">"
        let _ = open.remove(t)
      } else if not space(after) and not fits(before, ascii-word) and before not in (")", "]") {
        open.insert(t, out.len())
      }
    } else if t.starts-with("^") {
      // A power (a^2+b^2) goes on after its second caret; x^2^ does not.
      new = if before in ("^", "[") or fits(after, word) or after in ("^", "(", "[", "{", "+", "-", "−") { none } else { "<sup>" + t.slice(1, -1) + "</sup>" }
    } else if t.starts-with("~") and not t.starts-with("~~") {
      // Not a range (~5-~10): the inner text ends as a word there.
      let ends = fits(t.slice(0, -1).clusters().last(), word)
      new = if before == "~" or after == "~" or (not ends and fits(after, word)) { none } else { "<sub>" + t.slice(1, -1) + "</sub>" }
    } else if t.starts-with(":") {
      let e = if fits(before, ascii-word) or fits(after, ascii-word) or before == ":" or after == ":" { none } else { json("emoji.json").at(t.slice(1, -1), default: none) }
      new = e
    }
    if new == none { new = t.clusters().first(); end = at + new.len() }
    out.push(new)
    pos = end
  }
  out.join("")
}

// "Term" lines, then ": definition" lines (and the lines that continue
// them), as one line of tags: Markdown is read in it (in a <dl> it is not).
#let def-line = regex("^ {0,3}:[ \\t]+(\\S.*)$")
#let no-term = regex("^[ \\t]*(?:[-+*#>|<]|\\d{1,9}[.)][ \\t])")
#let definitions(lines) = {
  if lines.len() < 2 or lines.first().match(no-term) != none or lines.first().match(def-line) != none { return lines }
  if lines.all(l => l.match(def-line) == none) { return lines }
  let out = ()
  let first = lines.position(l => l.match(def-line) != none)
  for (i, l) in lines.enumerate() {
    let d = l.match(def-line)
    if d != none { out.push(("dd", d.captures.at(0).trim())) } else if i < first or (not l.starts-with(regex("[ \\t]")) and i + 1 < lines.len() and lines.at(i + 1).match(def-line) != none) {
      out.push(("dt", l.trim()))
    } else { out.last().at(1) += " " + l.trim() }
  }
  ("<iui-dl>" + out.map(((tag, s)) => "<iui-" + tag + ">" + inline(s) + "</iui-" + tag + ">").join("") + "</iui-dl>",)
}

// What a line starts with: quote marks and list markers, then its text.
#let container = "^(?:[ \\t]*(?:>|(?:[-+*]|\\d{1,9}[.)])[ \\t]))*[ \\t]*"
#let fence = regex(container + "(`{3,}[^`]*|~{3,}.*)$")
#let pre-tag = regex("(?i)" + container + "<pre[\\s>]")
#let blank = regex("^[ \\t>]*$")
#let item = regex("^ {0,3}(?:[-+*]|\\d{1,9}[.)])(?:[ \\t]|$)")
#let link-def = regex("^ {0,3}\\[[^\\]^][^\\]]*\\]:")
#let heading-id = regex("[ \\t]*\\{#[A-Za-z0-9_][^{}\\s]*[^{}]*\\}[ \\t]*#*[ \\t]*$")
#let atx = regex(container + "#{1,6}[ \\t]")
#let setext = regex("^[ \\t>]*(?:=+|-+)[ \\t]*$")
#let table-rule = regex("^[ \\t>]*\\|?[ \\t]*:?-+:?[ \\t]*(?:\\|[ \\t]*:?-+:?[ \\t]*)*\\|?[ \\t]*$")

#let paragraph(lines) = {
  let lines = lines.enumerate().map(((i, l)) => {
    let titled = l.match(atx) != none or (i + 1 < lines.len() and lines.at(i + 1).match(setext) != none)
    if titled { l.replace(heading-id, "") } else { l }
  })
  let defined = definitions(lines)
  if defined.len() != lines.len() { return defined.first() }
  inline(lines.join("\n"), table: lines.any(l => l.contains("|") and l.match(table-rule) != none))
}

#let extend(md) = {
  if not md.contains(any-form) { return md }
  let out = ()
  let text = () // the lines of the paragraph so far
  let open = none // the open fence's marks
  let in-pre = false
  let in-list = false // indented lines are a list's, not code
  let gap = true // the line before was blank, or indented code
  for l in md.replace("\r\n", "\n").split("\n") {
    let keep = true
    let ends-code = false
    if open != none {
      let c = l.trim(regex("[ \\t>]"))
      if c.starts-with(open) and c.trim(open.first()) == "" { open = none }
    } else if in-pre {
      if lower(l).contains("</pre>") { in-pre = false }
    } else if l.match(fence) != none {
      open = l.match(fence).captures.at(0).match(regex("^(?:`+|~+)")).text
    } else if l.match(pre-tag) != none {
      in-pre = not lower(l).contains("</pre>")
    } else if l.match(blank) != none {
      ends-code = true
    } else if gap and not in-list and l.match(regex("^(?: {4}| {0,3}\\t)")) != none {
      ends-code = true
    } else if l.match(link-def) == none {
      keep = false
      if l.match(item) != none { in-list = true } else if gap and not l.starts-with(regex("[ \\t]")) { in-list = false }
    }
    gap = ends-code
    if keep {
      if text.len() > 0 { out.push(paragraph(text)); text = () }
      out.push(l)
    } else { text.push(l) }
  }
  if text.len() > 0 { out.push(paragraph(text)) }
  out.join("\n")
}
