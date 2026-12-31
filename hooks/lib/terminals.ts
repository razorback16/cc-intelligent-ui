// The terminals' own settings (iTerm2, Ghostty, kitty, Rio, cmux): their
// backgrounds and fonts from their config files and profiles (pure; the
// reads on the host are in host.ts).
import type { IuiTheme } from '../../types'
import { luminanceOf, modeOfLuminance, type Rgb } from './mode'
import { x11ColorOf } from './x11'

// ---- A terminal's colours ---------------------------------------------------

export const ANSI_NAMES = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'] as const
// The terminal's own colours as `#rrggbb`, by the names a theme's `terminal`
// part uses: foreground, background, bold (when bold text has a colour of its
// own), the ANSI colours (red) and the bright ones (bright-red). One that is
// not known is left out.
export type TermColors = Record<string, string>
const ansiName = (n: number) => (n < 8 ? ANSI_NAMES[n]! : `bright-${ANSI_NAMES[n - 8]}`)

// `#rgb`, `#rrggbb` or `#rrggbbaa` (the alpha is dropped), with or without `#`, as `#rrggbb`; '' for anything else.
export function hexOf(text: string): string {
  const m = /^\s*#?([0-9a-f]{3}|[0-9a-f]{6}(?:[0-9a-f]{2})?)\s*$/i.exec(text)
  if (!m) return ''
  const v = m[1]!.toLowerCase()
  return `#${v.length === 3 ? v.replace(/./g, '$&$&') : v.slice(0, 6)}`
}

// The colours `valueOf` gives by name, else the terminal's defaults. A
// value that is set but not understood is left out: it is not the default.
function colorsOf(valueOf: (name: string) => string, defaults: Readonly<TermColors>): TermColors {
  const out: TermColors = {}
  for (const [name, value] of Object.entries(defaults)) {
    const hex = hexOf(valueOf(name) || value)
    if (hex) out[name] = hex
  }
  return out
}
// A terminal's default colours: the foreground, the background, then ANSI 0 to 15.
const defaultsOf = (foreground: string, background: string, ansi: string): TermColors =>
  Object.fromEntries([['foreground', foreground], ['background', background], ...ansi.split(' ').map((hex, n) => [ansiName(n), `#${hex}`])])

// An iTerm2 profile ("New Bookmarks" entry): the one named as ITERM_PROFILE
// says, else the default one.
export type ItermMark = Record<string, unknown>
export function pickProfile(marks: readonly unknown[], profile: string | undefined, defaultGuid: string): ItermMark | null {
  const list = marks.filter((x): x is ItermMark => !!x && typeof x === 'object' && !Array.isArray(x))
  return (profile ? list.find(b => b.Name === profile) : undefined) ?? list.find(b => b.Guid === defaultGuid.trim()) ?? null
}

// iTerm2's own appearance (Settings > Appearance > Theme, the
// TabStyleWithAutomaticOption default): 0 and 2 light, 1 and 3 dark;
// Automatic (4), Minimal (5), Compact (6) or no value follow the OS (null).
export function itermAppearanceOf(stdout: string): IuiTheme | null {
  const v = stdout.trim()
  if (v === '0' || v === '2') return 'light'
  if (v === '1' || v === '3') return 'dark'
  return null
}

// To linear sRGB from the other colour spaces of an iTerm2 colour: Display
// P3, and macOS's calibrated RGB ("Calibrated", or no "Color Space": older
// profiles). From the ICC profiles of macOS 27.
const P3_TO_SRGB = [[1.22494, -0.22494, 0], [-0.04206, 1.04206, 0], [-0.01964, -0.07864, 1.09828]]
const CALIBRATED_TO_SRGB = [[1.0253, -0.0266, 0.0013], [0.0194, 0.948, 0.0326], [-0.0018, -0.0014, 1.0032]]
const CALIBRATED_GAMMA = 1.80078125
const srgbToLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const linearToSrgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
function toSrgb(rgb: readonly number[], space: unknown): number[] {
  if (space === 'sRGB') return [...rgb]
  const isP3 = space === 'P3'
  const linear = rgb.map(v => (isP3 ? srgbToLinear(v) : Math.max(0, v) ** CALIBRATED_GAMMA))
  return (isP3 ? P3_TO_SRGB : CALIBRATED_TO_SRGB).map(row => linearToSrgb(Math.min(1, Math.max(0, row.reduce((sum, k, i) => sum + k * linear[i]!, 0)))))
}

// An iTerm2 colour ({ "Red Component": 0..1, …, "Color Space" }) in sRGB, or null.
function itermColorOf(value: unknown): Rgb | null {
  if (!value || typeof value !== 'object') return null
  const c = value as Record<string, unknown>
  const [r, g, b] = [c['Red Component'], c['Green Component'], c['Blue Component']]
  if (typeof r !== 'number' || typeof g !== 'number' || typeof b !== 'number') return null
  const [sr, sg, sb] = toSrgb([r, g, b], c['Color Space'])
  return { r: sr!, g: sg!, b: sb! }
}

// The mode of the iTerm2 profile's background: the profile named as
// ITERM_PROFILE says, else the default one. A profile with separate colours
// for light and dark mode uses the set `appearance` gives (the OS's when
// iTerm2 follows it; null when that is not known). `bookmarks` is the JSON of
// the plist's "New Bookmarks" array.
export function itermModeOf(bookmarks: string, profile: string | undefined, defaultGuid: string, appearance: IuiTheme | null): IuiTheme | null {
  let list: unknown
  try {
    list = JSON.parse(bookmarks)
  } catch {
    return null
  }
  if (!Array.isArray(list)) return null
  const mark = pickProfile(list, profile, defaultGuid)
  if (!mark) return null
  const separate = mark['Use Separate Colors for Light and Dark Mode'] === true
  if (separate && !appearance) return null
  const key = separate ? `Background Color (${appearance === 'dark' ? 'Dark' : 'Light'})` : 'Background Color'
  const bg = itermColorOf(mark[key]) ?? itermColorOf(mark['Background Color'])
  return bg ? modeOfLuminance(luminanceOf(bg)) : null
}

// The colours of the same profile and set as itermModeOf's background. Its
// "Bold Color" counts when the profile uses it ("Use Bright Bold", its key
// for historical reasons). A colour it does not have is left out.
export function itermColorsOf(bookmarks: string, profile: string | undefined, defaultGuid: string, appearance: IuiTheme | null): TermColors {
  let list: unknown
  try {
    list = JSON.parse(bookmarks)
  } catch {
    return {}
  }
  const mark = Array.isArray(list) ? pickProfile(list, profile, defaultGuid) : null
  if (!mark) return {}
  const separate = mark['Use Separate Colors for Light and Dark Mode'] === true
  if (separate && !appearance) return {}
  const at = (key: string) => (separate ? mark[`${key} (${appearance === 'dark' ? 'Dark' : 'Light'})`] : undefined) ?? mark[key]
  const out: TermColors = {}
  const put = (name: string, key: string) => {
    const c = itermColorOf(at(key))
    if (c) out[name] = `#${[c.r, c.g, c.b].map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`
  }
  put('foreground', 'Foreground Color')
  put('background', 'Background Color')
  if (at('Use Bright Bold')) put('bold', 'Bold Color')
  for (let n = 0; n < 16; n++) put(ansiName(n), `Ansi ${n} Color`)
  return out
}

// "MesloLGS-NF-Regular 14" (iTerm2's Normal Font) → PostScript name and size.
// As iTerm2 reads it: the name to the first space, the size, then any
// settings (`{"featureSettings":…}`), which are skipped.
export function parseFontSpec(spec: string): { name: string; size: number } | null {
  const m = /^\s*(\S+) +(\d+(?:\.\d+)?)(?:\s|$)/.exec(spec)
  return m ? { name: m[1]!, size: Number(m[2]) } : null
}

// The Normal Font of the iTerm2 profile in use: the bookmark named
// ITERM_PROFILE, else the default bookmark. `bookmarks` is the JSON of the
// plist's "New Bookmarks" array. Null when that is not JSON or has no such
// profile; '' when the profile has no font.
export function itermFontOf(bookmarks: string, profile: string | undefined, defaultGuid: string): string | null {
  let list: unknown
  try {
    list = JSON.parse(bookmarks)
  } catch {
    return null
  }
  if (!Array.isArray(list)) return null
  const mark = pickProfile(list, profile, defaultGuid)
  if (!mark) return null
  const font = mark['Normal Font']
  return typeof font === 'string' ? font.trim() : ''
}

// Ghostty's background when its config sets none and no theme.
export const GHOSTTY_DEFAULT_BG = '#282c34'

// `#rrggbb` or `rrggbb` in 0..1, or null (X11 colour names are not known).
export function hexColorOf(text: string): Rgb | null {
  const m = /^\s*#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})\s*$/i.exec(text)
  return m ? { r: parseInt(m[1]!, 16) / 255, g: parseInt(m[2]!, 16) / 255, b: parseInt(m[3]!, 16) / 255 } : null
}

// The last value of `key = value` in a Ghostty config or theme file, or ''.
export function ghosttyValueOf(config: string, key: string): string {
  let value = ''
  for (const line of config.split('\n')) {
    const m = /^\s*([\w-]+)\s*=\s*(.*?)\s*$/.exec(line)
    if (m && m[1] === key) value = m[2]!.replace(/^"(.*)"$/, '$1')
  }
  return value
}

// Ghostty's `theme`: one name, or `light:A,dark:B` (in either order).
export function ghosttyThemesOf(value: string): { light: string; dark: string } | null {
  const pair: Record<string, string> = {}
  for (const part of value.split(',')) {
    const m = /^\s*(light|dark)\s*:\s*(.*?)\s*$/i.exec(part)
    if (m && m[2]) pair[m[1]!.toLowerCase()] = m[2]
  }
  return pair.light && pair.dark ? { light: pair.light, dark: pair.dark } : null
}

// The files a Ghostty theme name can be: an absolute path as is, else the
// user's themes folder, then the themes Ghostty ships.
export function ghosttyThemePaths(name: string, o: { xdgConfig?: string; home: string; resources?: string }): string[] {
  if (name.startsWith('/')) return [name]
  if (name.startsWith('~/')) return [`${o.home}${name.slice(1)}`]
  const config = o.xdgConfig || `${o.home}/.config`
  return [
    `${config}/ghostty/themes/${name}`,
    `${o.home}/Library/Application Support/com.mitchellh.ghostty/themes/${name}`,
    ...(o.resources ? [`${o.resources}/themes/${name}`] : []),
    `/Applications/Ghostty.app/Contents/Resources/ghostty/themes/${name}`,
    `/usr/share/ghostty/themes/${name}`,
    `/usr/local/share/ghostty/themes/${name}`,
  ]
}

// The themes of cmux's adaptive default (0.65), which it carries.
export const CMUX_DEFAULT_THEMES = { light: 'Apple System Colors Light', dark: 'Apple System Colors' } as const

// The background Ghostty draws, from `ghostty +show-config` (which prints the
// values that differ from the defaults, a single theme's colours merged in).
// With `light:A,dark:B` the shown background is one theme's, so the one for
// `appearance` is taken from `themeBg` (each theme file's background) unless
// the config sets a background of its own (it then matches neither theme).
// Null when the appearance is needed but not known.
export function ghosttyBackgroundOf(config: string, appearance: IuiTheme | null, themeBg: { light?: string; dark?: string }): string | null {
  const shown = ghosttyValueOf(config, 'background')
  const pair = ghosttyThemesOf(ghosttyValueOf(config, 'theme'))
  if (!pair) return shown || GHOSTTY_DEFAULT_BG
  const same = (a?: string, b?: string) => !!a && !!b && a.replace('#', '').toLowerCase() === b.replace('#', '').toLowerCase()
  const fromTheme = !shown || same(shown, themeBg.light) || same(shown, themeBg.dark)
  if (!fromTheme) return shown
  if (!appearance) return null
  return themeBg[appearance] || null
}

// Ghostty's default colours (1.4.0, `+show-config --default`).
const GHOSTTY_COLORS = defaultsOf('#ffffff', GHOSTTY_DEFAULT_BG, '1d1f21 cc6666 b5bd68 f0c674 81a2be b294bb 8abeb7 c5c8c6 666666 d54e53 b9ca4a e7c547 7aa6da c397d8 70c0b1 eaeaea')

// The colours in a Ghostty config or theme file by name; `palette = N=#rrggbb` sets ANSI N.
export function ghosttyOwnColors(config: string): TermColors {
  const out: TermColors = {}
  for (const line of config.split('\n')) {
    const m = /^\s*palette\s*=\s*"?\s*(\d+)\s*=\s*([^"\s]+)/.exec(line)
    if (m && Number(m[1]) < 16) out[ansiName(Number(m[1]))] = m[2]!
  }
  for (const [name, key] of [['foreground', 'foreground'], ['background', 'background'], ['bold', 'bold-color']] as const) {
    const value = ghosttyValueOf(config, key)
    if (value) out[name] = value
  }
  return out
}

// The colours Ghostty draws, by the rule of ghosttyBackgroundOf: with
// `light:A,dark:B`, a shown colour that is one of the two themes' is the
// theme's for `appearance`. `themes`: the text of each theme's file.
export function ghosttyColorsOf(config: string, appearance: IuiTheme | null, themes: { light?: string; dark?: string }): TermColors {
  const shown = ghosttyOwnColors(config)
  const pair = ghosttyThemesOf(ghosttyValueOf(config, 'theme'))
  // `bold-color = bright` is for the ANSI colours: no colour of its own for the text.
  const defaults = { ...GHOSTTY_COLORS, ...(hexOf(shown.bold ?? '') ? { bold: shown.bold! } : {}) }
  if (!pair) return colorsOf(name => shown[name] ?? '', defaults)
  if (!appearance || themes[appearance] === undefined) return {}
  const [light, dark] = [ghosttyOwnColors(themes.light ?? ''), ghosttyOwnColors(themes.dark ?? '')]
  const its = appearance === 'dark' ? dark : light
  return colorsOf(name => {
    const own = shown[name]
    const isTheme = !own || [light[name], dark[name]].some(v => !!v && hexOf(v) === hexOf(own))
    return (isTheme ? its[name] : own) ?? ''
  }, defaults)
}

// The font Ghostty carries and draws when no font-family is set.
export const GHOSTTY_DEFAULT_FONT = 'JetBrains Mono'

// fontconfig's `%{family}` (fc-match -f): the first of its names, which
// can be a list (`Noto Sans Mono,Noto Sans Mono Regular`).
export const familyOfFc = (stdout: string) => (stdout.split(',')[0] ?? '').trim()

// Ghostty's `font-family` list: `ghostty +show-config` (with cmux's own
// config after it). An empty value clears the list.
export function ghosttyFontsOf(config: string): string[] {
  let list: string[] = []
  for (const line of config.split('\n')) {
    const m = /^\s*font-family\s*=\s*(.*?)\s*$/.exec(line)
    if (!m) continue
    const family = m[1]!.replace(/^"(.*)"$/, '$1').trim()
    list = family ? [...list, family] : []
  }
  return list
}

// The first font of Ghostty's `font-family` list, or null.
export const ghosttyFontOf = (config: string): string | null => ghosttyFontsOf(config)[0] ?? null

// The font kitty draws on macOS for `monospace` and for a font it does not find.
export const KITTY_MAC_FONT = 'Menlo'

// kitty's background when no config or auto theme sets one.
export const KITTY_DEFAULT_BG = '#000000'
// At most this many kitty config files are read (kitty.conf and its includes).
const KITTY_MAX_FILES = 32
export type KittyEntries = [key: string, value: string][]

// The `key value` lines of a kitty config file, in order. A comment is a
// line that starts with `#`.
export function kittyLinesOf(text: string): KittyEntries {
  const out: KittyEntries = []
  for (const raw of text.split('\n')) {
    const m = /^([a-zA-Z][a-zA-Z0-9_-]*)\s+(.+)$/.exec(raw.trim())
    if (m) out.push([m[1]!, m[2]!.trim()])
  }
  return out
}

// The last value of `key` in kitty config entries, or ''.
export function kittyValueOf(entries: KittyEntries, key: string): string {
  let value = ''
  for (const [k, v] of entries) if (k === key) value = v
  return value
}

// The file an `include` names: `~` is the home folder, `$X` / `${X}` come
// from `vars` (others stay), and a relative path starts at the folder of the
// file that has the line.
export function kittyIncludePath(value: string, dir: string, o: { home: string; vars?: Readonly<Record<string, string>> }): string {
  const vars = o.vars ?? {}
  let path = value.trim().replace(/\$(?:\{(\w+)\}|(\w+))/g, (all: string, a?: string, b?: string) => vars[a ?? b ?? ''] ?? all)
  if (path === '~' || path.startsWith('~/')) path = `${o.home}${path.slice(1)}`
  return path.startsWith('/') ? path : `${dir.replace(/\/+$/, '')}/${path}`
}

// A kitty config file with its `include` files in place (as kitty reads
// them: each file once, so no loops). `globinclude`, `envinclude` and
// `geninclude` are skipped. `readText` gives null for a file it can't read.
export async function kittyEntriesOf(
  path: string,
  readText: (path: string) => Promise<string | null>,
  o: { home: string; vars?: Readonly<Record<string, string>> },
  seen = new Set<string>(),
): Promise<KittyEntries> {
  if (seen.has(path) || seen.size >= KITTY_MAX_FILES) return []
  seen.add(path)
  const text = await readText(path)
  if (text === null) return []
  const dir = path.replace(/\/[^/]*$/, '') || '/'
  const out: KittyEntries = []
  for (const [key, value] of kittyLinesOf(text)) {
    if (key === 'include') out.push(...(await kittyEntriesOf(kittyIncludePath(value, dir, o), readText, o, seen)))
    else out.push([key, value])
  }
  return out
}

// The folders kitty looks in for kitty.conf, in order: KITTY_CONFIG_DIRECTORY
// alone when set; else XDG_CONFIG_HOME's, ~/.config's, and on macOS
// ~/Library/Preferences's.
export function kittyConfigDirsOf(o: { kittyDir?: string; xdgConfig?: string; home: string; isMac: boolean }): string[] {
  if (o.kittyDir) return [o.kittyDir]
  const dirs = [...(o.xdgConfig ? [`${o.xdgConfig}/kitty`] : []), `${o.home}/.config/kitty`, ...(o.isMac ? [`${o.home}/Library/Preferences/kitty`] : [])]
  return [...new Set(dirs)]
}

// kitty's `font_family`: a family name, `family="…" style=…` (kitty 0.36+),
// or `postscript_name=…`. Null for the system's monospace font (`monospace`,
// `auto`, or no value).
export function kittyFontOf(value: string): { family: string } | { postscript: string } | null {
  const v = value.trim()
  const unquote = (s: string) => s.replace(/^(["'])(.*)\1$/, '$2').trim()
  const isSystem = (s: string) => !s || /^(monospace|auto)$/i.test(s)
  if (/^[a-z_]+=/.test(v)) {
    const pairs: Record<string, string> = {}
    for (const m of v.matchAll(/([a-z_]+)=("[^"]*"|'[^']*'|\S+)/g)) pairs[m[1]!] = unquote(m[2]!)
    if (pairs.family !== undefined) return isSystem(pairs.family) ? null : { family: pairs.family }
    return pairs.postscript_name ? { postscript: pairs.postscript_name } : null
  }
  const name = unquote(v)
  return isSystem(name) ? null : { family: name }
}

// The OS colour scheme as kitty sees it, from GNOME's `color-scheme`:
// 'default' is no preference. Null for anything else.
export function kittySchemeOfGnome(stdout: string): 'dark' | 'light' | 'no-preference' | null {
  const v = stdout.trim().replace(/^'|'$/g, '')
  return v === 'prefer-dark' ? 'dark' : v === 'prefer-light' ? 'light' : v === 'default' ? 'no-preference' : null
}

// The auto theme file kitty (0.38+) uses for an OS colour scheme, when it
// exists in the config folder. Its colours replace all others.
export const kittyAutoFileOf = (scheme: 'dark' | 'light' | 'no-preference') => `${scheme}-theme.auto.conf`

// The background kitty draws: the auto theme file's (kitty's defaults
// first, then the file) when one applies, else kitty.conf's with its
// includes, else kitty's default.
export function kittyBackgroundOf(conf: KittyEntries, auto: { file: string; entries: KittyEntries } | null): { bg: string; detail: string } {
  if (auto) return { bg: kittyColorOf(kittyValueOf(auto.entries, 'background')) || KITTY_DEFAULT_BG, detail: `${auto.file} background` }
  const own = kittyColorOf(kittyValueOf(conf, 'background'))
  return { bg: own || KITTY_DEFAULT_BG, detail: own ? 'config background' : 'default background' }
}

// A colour as kitty reads it (parse_color in its colors.c), as `#rrggbb`:
// #rgb, #rrggbb and longer, rgb:r/g/b, or an X11 name, and a comment after
// it. A form that is not read here (oklch, lab, rgbi) comes back as it is.
export function kittyColorOf(value: string): string {
  const text = value.trim().toLowerCase()
  const spec = text.startsWith('#') ? text.split(' ')[0]! : text.split('#')[0]!.trim()
  const m = /^(?:#(?:[0-9a-f]{3}){1,4}|rgb:([0-9a-f]+)\/([0-9a-f]+)\/([0-9a-f]+))$/.exec(spec)
  if (!m) return x11ColorOf(spec) || (spec === 'debianred' ? '#d70751' : value)
  const n = (spec.length - 1) / 3
  const parts = m[1] ? m.slice(1) : [0, 1, 2].map(i => spec.slice(1 + i * n, 1 + (i + 1) * n))
  return `#${parts.map(p => (p!.length === 1 ? p! + p! : p!.slice(0, 2))).join('')}`
}

// kitty's default colours (its options/definition.py).
const KITTY_COLORS = defaultsOf('#dddddd', KITTY_DEFAULT_BG, '000000 cc0403 19cb00 cecb00 0d73cc cb1ed1 0dcdcd dddddd 767676 f2201f 23fd00 fffd00 1a8fff fd28ff 14ffff ffffff')
// The colours kitty draws, from the same file as kittyBackgroundOf's.
export function kittyColorsOf(conf: KittyEntries, auto: { entries: KittyEntries } | null): TermColors {
  const entries = auto?.entries ?? conf
  const keys = new Map(Array.from({ length: 16 }, (_, n) => [ansiName(n), `color${n}`]))
  return colorsOf(name => kittyColorOf(kittyValueOf(entries, keys.get(name) ?? name)), KITTY_COLORS)
}

// Rio's background when neither its config nor a theme sets one.
export const RIO_DEFAULT_BG = '#0f0d0e'
// The font Rio carries and draws when the config names none (or one that
// it does not find): Cascadia Code NF, by its family name.
export const RIO_DEFAULT_FONT = 'Cascadia Code NF'
// The font a Rio up to 0.4 carries (no `fvar`, so it is not copied out).
export const RIO_OLD_FONT = 'Cascadia Code'

// The string values of a TOML file by dotted path (`[fonts.regular]` then
// `family = "X"` is `fonts.regular.family`). Only what Rio's few keys need:
// tables, dotted and quoted keys, one-line strings, one-line inline tables
// of strings, and `#` comments. Other values are skipped.
export function tomlStringsOf(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  const KEY = String.raw`(?:[\w-]+|"[^"]*"|'[^']*')`
  const pathOf = (key: string) => [...key.matchAll(new RegExp(KEY, 'g'))].map(m => m[0].replace(/^(["'])(.*)\1$/, '$2')).join('.')
  const stringOf = (value: string) => {
    const m = /^"((?:[^"\\]|\\.)*)"|^'([^']*)'/.exec(value)
    if (!m) return null
    return m[2] ?? m[1]!.replace(/\\(["\\])/g, '$1')
  }
  const head = new RegExp(String.raw`^\[\[?\s*(${KEY}(?:\s*\.\s*${KEY})*)\s*\]\]?\s*(?:#.*)?$`)
  const entry = new RegExp(String.raw`^(${KEY}(?:\s*\.\s*${KEY})*)\s*=\s*(.*)$`)
  const pair = new RegExp(String.raw`(${KEY})\s*=\s*("(?:[^"\\]|\\.)*"|'[^']*')`, 'g')
  let table = ''
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    const h = head.exec(line)
    if (h) {
      table = pathOf(h[1]!)
      continue
    }
    const m = entry.exec(line)
    if (!m) continue
    const key = [table, pathOf(m[1]!)].filter(Boolean).join('.')
    const value = m[2]!
    if (value.startsWith('{')) {
      for (const p of value.matchAll(pair)) {
        const s = stringOf(p[2]!)
        if (s !== null) out[`${key}.${pathOf(p[1]!)}`] = s
      }
    } else {
      const s = stringOf(value)
      if (s !== null) out[key] = s
    }
  }
  return out
}

// Rio's config folder: RIO_CONFIG_HOME, else (not on macOS) XDG_CONFIG_HOME's
// rio, else ~/.config/rio.
export function rioConfigDirOf(o: { rioHome?: string; xdgConfig?: string; home: string; isMac: boolean }): string {
  if (o.rioHome) return o.rioHome
  return `${!o.isMac && o.xdgConfig ? o.xdgConfig : `${o.home}/.config`}/rio`
}

// A Rio theme's file: `themes/<name>` in the config folder, with its
// extension made `.toml` (as Rio does).
export function rioThemePath(dir: string, name: string): string {
  const file = `${name.replace(/(\/[^/.]+|^[^/.]+)\.[^./]*$/, '$1')}.toml`
  return file.startsWith('/') ? file : `${dir}/themes/${file}`
}

// The theme names a Rio config uses: `theme`, and both `[adaptive-theme]`
// names when the config has the two.
export function rioThemeNamesOf(config: Readonly<Record<string, string>>): string[] {
  const { theme, 'adaptive-theme.light': light, 'adaptive-theme.dark': dark } = config
  return [...new Set([...(theme ? [theme] : []), ...(light && dark ? [light, dark] : [])])]
}

// Rio's `force-theme`, when it is dark or light.
export const rioForcedOf = (config: Readonly<Record<string, string>>): IuiTheme | null => {
  const v = config['force-theme']
  return v === 'dark' || v === 'light' ? v : null
}

// The background Rio draws. With both `[adaptive-theme]` files found, the one
// for `force-theme`, else for `appearance` (the OS); else the `theme` file's;
// else the config's `[colors] background`. A theme file replaces all the
// config's colours. `themes` holds each file's text by name (null: not found).
export function rioBackgroundOf(config: Readonly<Record<string, string>>, appearance: IuiTheme | null, themes: Readonly<Record<string, string | null>>): { bg: string; detail: string } {
  // #rrggbbaa: the alpha is dropped.
  const opaque = (bg: string) => bg.replace(/^(#?[0-9a-f]{6})[0-9a-f]{2}$/i, '$1')
  const has = (name: string | undefined): name is string => !!name && typeof themes[name] === 'string'
  const bgOf = (name: string) => ({ bg: opaque(tomlStringsOf(themes[name]!)['colors.background'] || RIO_DEFAULT_BG), detail: `theme ${name} background` })
  const { 'adaptive-theme.light': light, 'adaptive-theme.dark': dark, theme } = config
  const which = rioForcedOf(config) ?? appearance
  if (has(light) && has(dark) && which) return bgOf(which === 'dark' ? dark : light)
  if (has(theme)) return bgOf(theme)
  const own = config['colors.background']
  return { bg: opaque(own || RIO_DEFAULT_BG), detail: own ? 'config background' : 'default background' }
}

// Rio's default colours (its config/colors/defaults.rs).
const RIO_COLORS = defaultsOf('#ffffff', RIO_DEFAULT_BG, '393a3d ff1261 2ad947 fcba28 2d9aff dd30ff 17d5df e7e7e7 6b6b6b c55555 aac474 feca88 82b8c8 c28cb8 93d3c3 f8f8f8')
// The colours Rio draws, from the same file as rioBackgroundOf's (`light-red` is ANSI bright red).
export function rioColorsOf(config: Readonly<Record<string, string>>, appearance: IuiTheme | null, themes: Readonly<Record<string, string | null>>): TermColors {
  const { 'adaptive-theme.light': light, 'adaptive-theme.dark': dark, theme } = config
  const textOf = (name: string | undefined) => (name ? (themes[name] ?? null) : null)
  const which = rioForcedOf(config) ?? appearance
  const adaptive = which && textOf(light) !== null && textOf(dark) !== null ? textOf(which === 'dark' ? dark : light) : null
  const file = adaptive ?? textOf(theme)
  const from = file === null ? config : tomlStringsOf(file)
  return colorsOf(name => from[`colors.${name.replace('bright-', 'light-')}`] ?? '', RIO_COLORS)
}

// Rio's font: `[fonts] family` (it sets every style), else `[fonts.regular]
// family`, else the one Rio carries (also for `cascadiacode`, its default
// name, in any case and spacing: Rio then never looks in the system).
export function rioFontOf(config: Readonly<Record<string, string>>): string {
  const family = (config['fonts.family'] || config['fonts.regular.family'] || '').trim()
  return !family || family.replace(/ /g, '').toLowerCase() === 'cascadiacode' ? RIO_DEFAULT_FONT : family
}

// iTerm2: TERM_PROGRAM says so; with no TERM_PROGRAM (it is not always
// passed on), ITERM_PROFILE, ITERM_SESSION_ID or LC_TERMINAL=iTerm2 say so.
// Another TERM_PROGRAM always wins.
export function isItermIn(env: { program: string; profile?: string; session?: string; lcTerminal?: string }): boolean {
  if (env.program) return /^iTerm/i.test(env.program)
  return !!env.profile || !!env.session || /^iTerm2$/i.test(env.lcTerminal ?? '')
}

// A JSONC file (JSON with // and /* */ comments and trailing commas) as a
// value; null when it is not valid.
export function jsoncOf(text: string): unknown {
  const plain = text
    .replace(/"(?:[^"\\]|\\.)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, m => (m.startsWith('"') ? m : ''))
    .replace(/"(?:[^"\\]|\\.)*"|,(\s*[}\]])/g, (m, tail?: string) => tail ?? m)
  try {
    return JSON.parse(plain)
  } catch {
    return null
  }
}

export type CmuxAppearance = 'system' | 'light' | 'dark'
// The cmux settings Intelligent UI needs, from cmux.json: `app.appearance` and
// `terminal.adaptiveDefaultTheme` (nested objects, or dotted keys).
export function cmuxSettingsOf(json: unknown): { appearance?: CmuxAppearance; adaptive?: boolean } {
  const at = (path: string): unknown => {
    if (!json || typeof json !== 'object') return undefined
    const flat = (json as Record<string, unknown>)[path]
    if (flat !== undefined) return flat
    let v: unknown = json
    for (const part of path.split('.')) v = v && typeof v === 'object' ? (v as Record<string, unknown>)[part] : undefined
    return v
  }
  const appearance = at('app.appearance')
  const adaptive = at('terminal.adaptiveDefaultTheme')
  return {
    ...(appearance === 'system' || appearance === 'light' || appearance === 'dark' ? { appearance } : {}),
    ...(typeof adaptive === 'boolean' ? { adaptive } : {}),
  }
}

// cmux's appearance: cmux.json's value wins over the one saved in Settings
// (`defaults read com.cmuxterm.app appearanceMode`); else system.
export function cmuxAppearanceOf(file: CmuxAppearance | undefined, saved: string): CmuxAppearance {
  const v = saved.trim().toLowerCase()
  return file ?? (v === 'light' || v === 'dark' ? v : 'system')
}

// cmux's own Ghostty config: its themes picker (Settings > Themes, `cmux
// themes`) writes `theme = …` there, and cmux loads it after the Ghostty
// config files. `ghostty +show-config` does not read it.
export const cmuxGhosttyConfigPath = (home: string) => `${home}/Library/Application Support/com.cmuxterm.app/config.ghostty`

// The config cmux draws with: `ghostty +show-config`, then cmux's own config
// (its values win, as the last value of a key does). One theme name there
// becomes `light:X,dark:X`: +show-config did not merge its colours in, so
// ghosttyBackgroundOf reads its background from the theme file.
export function cmuxConfigOf(shown: string, own: string): string {
  if (!own.trim()) return shown
  const theme = ghosttyValueOf(own, 'theme')
  if (!theme || ghosttyThemesOf(theme)) return `${shown}\n${own}`
  return `${shown}\n${own}\ntheme = light:${theme},dark:${theme}`
}

// Whether `ghostty +show-config` shows colours of the user's own (a theme,
// a background, a foreground or a palette). cmux then uses them; else its
// adaptive default theme follows cmux's appearance.
export function ghosttyHasColors(config: string): boolean {
  return ['theme', 'background', 'foreground', 'palette'].some(key => ghosttyValueOf(config, key) !== '')
}
