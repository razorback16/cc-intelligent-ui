// The terminal's own colours: read from each terminal's settings, and given
// to a theme that takes them (claude-code). The drawing is in colors-sh-test.sh.
import { expect, mock, test } from 'claude-code/testing'

import { ghosttyColorsOf, ghosttyOwnColors, hexOf, itermColorsOf, kittyBackgroundOf, kittyColorOf, kittyColorsOf, kittyLinesOf, rioColorsOf, tomlStringsOf } from '../hooks/register'

test('a colour as #rrggbb: three or six digits, with or without #, the alpha dropped; a name is not known', () => {
  expect(['#C4C4C4', 'c4c4c4', '#abc', '#11223344', ' #010203 '].map(hexOf)).toEqual(['#c4c4c4', '#c4c4c4', '#aabbcc', '#112233', '#010203'])
  expect(['', 'red', '#12345', 'rgb:1/2/3', 'cell-foreground'].map(hexOf)).toEqual(['', '', '', '', ''])
})

// ---- Ghostty -----------------------------------------------------------------

// As `ghostty +show-config` prints them (1.4.0): all 256 palette lines once one is set.
const SHOWN = 'foreground = #c4c4c4\npalette = 0=#1d1f21\npalette = 4=#112233\npalette = 12=#445566\npalette = 200=#ff00d7\n'

test("Ghostty's colours: the config's over its defaults", () => {
  expect(ghosttyColorsOf('font-size = 13\n', null, {})).toMatchObject({ foreground: '#ffffff', background: '#282c34', red: '#cc6666', 'bright-blue': '#7aa6da', 'bright-white': '#eaeaea' })
  const c = ghosttyColorsOf(SHOWN, null, {})
  expect(c).toMatchObject({ foreground: '#c4c4c4', blue: '#112233', 'bright-blue': '#445566', red: '#cc6666' })
  // Foreground, background and the 16 ANSI colours; no bold colour.
  expect(Object.keys(c).length).toBe(18)
})

test("Ghostty's bold-color: a colour is the bold text's; `bright` is not a colour", () => {
  expect(ghosttyColorsOf('bold-color = #FAFAFA\n', null, {}).bold).toBe('#fafafa')
  expect('bold' in ghosttyColorsOf('bold-color = bright\n', null, {})).toBe(false)
})

test('Ghostty with a light and a dark theme: +show-config shows one, the theme for the appearance counts, a colour of the config wins', () => {
  const light = 'palette = 1=#d20f39\npalette = 4=#1e66f5\nbackground = #eff1f5\nforeground = #4c4f69\n'
  const dark = 'palette = 1=#ff5555\npalette = 4=#bd93f9\nbackground = #282a36\nforeground = #f8f8f2\n'
  const config = `theme = light:Day,dark:Night\n${light}`
  expect(ghosttyColorsOf(config, 'dark', { light, dark })).toMatchObject({ foreground: '#f8f8f2', background: '#282a36', red: '#ff5555', blue: '#bd93f9', green: '#b5bd68' })
  expect(ghosttyColorsOf(config, 'light', { light, dark })).toMatchObject({ foreground: '#4c4f69', red: '#d20f39' })
  const own = config.replace('#1e66f5', '#0000ff').replace('#4c4f69', '#c4c4c4')
  expect(ghosttyColorsOf(own, 'dark', { light, dark })).toMatchObject({ foreground: '#c4c4c4', blue: '#0000ff', red: '#ff5555' })
  // The appearance or the theme's file is not known: no colours, not wrong ones.
  expect(ghosttyColorsOf(config, null, { light, dark })).toEqual({})
  expect(ghosttyColorsOf(config, 'dark', { light })).toEqual({})
  expect(ghosttyOwnColors('palette = 16=#000000\npalette = "7=#fff"\n').white).toBe('#fff')
})

// ---- iTerm2 ------------------------------------------------------------------

const color = (r: number, g: number, b: number) => ({ 'Red Component': r, 'Green Component': g, 'Blue Component': b, 'Color Space': 'sRGB' })
test("iTerm2's colours: the profile's, its bold colour when it is used, the set for the appearance", () => {
  const mark = { Name: 'P', Guid: 'G', 'Foreground Color': color(0.768, 0.768, 0.768), 'Background Color': color(0, 0, 0), 'Ansi 12 Color': color(0.2, 0.4, 1), 'Bold Color': color(1, 1, 1) }
  const of = (m: object, appearance: 'light' | 'dark' | null = null) => itermColorsOf(JSON.stringify([m]), 'P', 'G', appearance)
  expect(of(mark)).toEqual({ foreground: '#c4c4c4', background: '#000000', 'bright-blue': '#3366ff' })
  expect(of({ ...mark, 'Use Bright Bold': true }).bold).toBe('#ffffff')
  const both = { ...mark, 'Use Separate Colors for Light and Dark Mode': true, 'Foreground Color (Light)': color(0, 0, 0), 'Foreground Color (Dark)': color(1, 0, 0), 'Use Bright Bold': true, 'Use Bright Bold (Dark)': false }
  expect(of(both, 'light')).toMatchObject({ foreground: '#000000', bold: '#ffffff' })
  expect(of(both, 'dark').foreground).toBe('#ff0000')
  expect('bold' in of(both, 'dark')).toBe(false)
  expect(of(both)).toEqual({})
  expect(itermColorsOf('not json', 'P', 'G', null)).toEqual({})
})

test("iTerm2's colours in Display P3 or macOS's calibrated RGB become sRGB, as macOS converts them", () => {
  const of = (rgb: [number, number, number], space?: string) => {
    const { 'Color Space': _, ...plain } = color(...rgb)
    return itermColorsOf(JSON.stringify([{ Name: 'P', Guid: 'G', 'Foreground Color': space ? { ...plain, 'Color Space': space } : plain }]), 'P', 'G', null).foreground
  }
  // The values of NSColor on macOS 27, each at most 1 of 255 away (rounding).
  const near = (hex: string | undefined, want: number[]) => want.every((v, i) => Math.abs(Number.parseInt(hex!.slice(1 + i * 2, 3 + i * 2), 16) - v) <= 1)
  const p3: [[number, number, number], number[]][] = [[[1, 0, 0], [255, 0, 0]], [[0.5, 0.5, 0.5], [128, 128, 128]], [[0.38, 0.76, 0.16], [44, 197, 0]], [[0.2, 0.4, 0.9], [26, 104, 238]], [[0.06, 0.09, 0.13], [13, 23, 34]]]
  for (const [rgb, want] of p3) expect(near(of(rgb, 'P3'), want)).toBe(true)
  const old: [[number, number, number], number[]][] = [[[1, 0, 0], [255, 38, 0]], [[0, 1, 0], [0, 249, 0]], [[0, 0, 1], [4, 51, 255]], [[0.77, 0.77, 0.77], [207, 207, 207]], [[0.38, 0.76, 0.16], [112, 201, 53]], [[0.06, 0.09, 0.13], [18, 31, 44]]]
  for (const [rgb, want] of old) expect(near(of(rgb), want)).toBe(true)
  expect(of([0.5, 0.5, 0.5], 'Calibrated')).toBe('#929292')
})

// ---- kitty and Rio ---------------------------------------------------------------

test("kitty's colours: kitty.conf's over its defaults; an auto theme file replaces them all; a form that is not read is left out", () => {
  const conf = kittyLinesOf('foreground #c4c4c4\ncolor4 #112233\ncolor12 oklch(0.6 0.2 250)\ncolor2 Dark Green # mine\n')
  expect(kittyColorsOf(conf, null)).toMatchObject({ foreground: '#c4c4c4', background: '#000000', blue: '#112233', red: '#cc0403', green: '#006400' })
  expect('bright-blue' in kittyColorsOf(conf, null)).toBe(false)
  expect(kittyColorsOf(conf, { entries: kittyLinesOf('color1 #ff0000\n') })).toMatchObject({ foreground: '#dddddd', red: '#ff0000', blue: '#0d73cc' })
})

test('a kitty colour: hex of any length, rgb:, and the X11 names, in any case and with a comment', () => {
  const cases: Record<string, string> = {
    '#fff': '#ffffff', '#A1B2C3': '#a1b2c3', '#a1b2c3 # mine': '#a1b2c3', '#111222333': '#112233', '#1111aaaaffff': '#11aaff', 'rgb:f/0a/1234': '#ff0a12',
    red: '#ff0000', 'Alice Blue': '#f0f8ff', aliceblue: '#f0f8ff', snow: '#fffafa', snow3: '#cdc9c9', green4: '#008b00', gray: '#bebebe', grey50: '#7f7f7f', gray100: '#ffffff', gray0: '#000000',
    'light gray # mine': '#d3d3d3', debianred: '#d70751',
  }
  for (const [text, want] of Object.entries(cases)) expect(`${text} ${kittyColorOf(text)}`).toBe(`${text} ${want}`)
  for (const text of ['gray101', 'snow5', 'nocolor', '#12', 'none', '']) expect(hexOf(kittyColorOf(text))).toBe('')
  expect(kittyBackgroundOf(kittyLinesOf('background beige\n'), null)).toEqual({ bg: '#f5f5dc', detail: 'config background' })
})

test("Rio's colours: [colors], or the theme's file, over its defaults; light-blue is the bright one", () => {
  const config = tomlStringsOf('[colors]\nforeground = "#c4c4c4"\nlight-blue = "#445566"\n')
  expect(rioColorsOf(config, null, {})).toMatchObject({ foreground: '#c4c4c4', 'bright-blue': '#445566', blue: '#2d9aff', background: '#0f0d0e' })
  const themed = tomlStringsOf('theme = "t"\n[colors]\nforeground = "#c4c4c4"\n')
  expect(rioColorsOf(themed, null, { t: '[colors]\nred = "#010203"\n' })).toMatchObject({ foreground: '#ffffff', red: '#010203' })
  const pair = tomlStringsOf('[adaptive-theme]\nlight = "l"\ndark = "d"\n')
  expect(rioColorsOf(pair, 'dark', { l: '[colors]\nred = "#111111"\n', d: '[colors]\nred = "#222222"\n' }).red).toBe('#222222')
})

// ---- From the terminal to the pictures ---------------------------------------------

const ok = (stdout: string, exitCode = 0) => ({ value: { exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } })
// Ghostty (or `env`) with Claude Code's theme `setting` and Ghostty's config; `osc11`: herdr's answer.
function world(on: any, o: { setting: string; config: () => string; env?: Record<string, string>; stored?: Record<string, unknown>; osc11?: string; files?: Record<string, string> }) {
  mock.store(on, o.stored)
  const clock = mock.clock(on)
  mock.env(on, { HOME: '/h', TERM_PROGRAM: 'ghostty', TERM: 'xterm-ghostty', ...o.env })
  on('config.list', async () => ({ value: [{ key: 'theme', value: o.setting }] as any }))
  on('config.set', async ($: any, e: any) => ({ value: e.value }))
  on('ui.toast', async () => ({ value: undefined }) as any)
  // The built-in themes: claude-code takes colours of the terminal, vscode none.
  on('fs.list', async ($: any, e: any, next: any) =>
    e.path.endsWith('/render/themes') ? { value: ['claude-code', 'vscode'].map(name => ({ name, kind: 'dir', size: 0, mtimeMs: 0, isLink: false })) } : next(e))
  on('fs.read', async ($: any, e: any, next: any) =>
    e.path.endsWith('/claude-code/theme.json') ? { value: '{"terminal":{"dark":{"fg":"foreground"}}}' } : e.path.endsWith('/vscode/theme.json') ? { value: '{}' }
      : o.files && e.path in o.files ? { value: o.files[e.path] } : o.files && !e.path.includes('/render/') ? { deny: 'no such file' } as any : next(e))
  const w = { clock, reads: 0 }
  on('process.run', async ($: any, e: any, next: any) => {
    const cmd: string = e.argv.join(' ')
    if (e.argv[0] === 'sh' && /cc-intelligent-ui-/.test(cmd)) return ok('/tmp/mdp\nDarwin\n')
    if (e.argv[0] === 'perl' && cmd.includes('11;?')) return ok(o.osc11 ?? '')
    if (e.argv[0] === 'sh' && cmd.includes('+show-config')) {
      w.reads++
      return ok(o.config())
    }
    if (e.argv[0] === 'defaults') return ok('', 1)
    return next(e)
  })
  return w
}
const colorsLine = async ($: any) => /^Theme colours: .*$/m.exec((await $.command.run({ command: 'iui', args: 'details' } as any)).text)?.[0]
const NOT_KNOWN = "Theme colours: the theme's own (your terminal's are not known here)"

test("with auto, the theme takes the terminal's colours, and follows a change of them", async ($, on) => {
  let config = 'foreground = #c4c4c4\n'
  const w = world(on, { setting: 'auto', config: () => config })
  expect(await colorsLine($)).toBe("Theme colours: your terminal's (text #c4c4c4)")
  config = 'foreground = #aabbcc\n'
  await w.clock.advance(3000)
  expect(await colorsLine($)).toBe("Theme colours: your terminal's (text #aabbcc)")
})

test("with a fixed theme, the colours are read once, with no poll; again when the setting changes", async ($, on) => {
  let config = 'foreground = #c4c4c4\n'
  const w = world(on, { setting: 'dark', config: () => config })
  expect(await colorsLine($)).toBe("Theme colours: your terminal's (text #c4c4c4)")
  const reads = w.reads
  config = 'foreground = #aabbcc\n'
  await w.clock.advance(60000)
  expect(w.reads).toBe(reads)
  await $.config.set({ key: 'theme', value: 'light' } as any)
  await w.clock.advance(0)
  expect(await colorsLine($)).toBe("Theme colours: your terminal's (text #aabbcc)")
})

test("cmux's adaptive default theme: the colours of the theme file that cmux carries", async ($, on) => {
  world(on, {
    setting: 'auto', config: () => 'font-size = 13\n', env: { CMUX_WORKSPACE_ID: 'w', CMUX_SURFACE_ID: 's', CMUX_SOCKET_PATH: '/s', GHOSTTY_RESOURCES_DIR: '/cmux/ghostty' },
    files: { '/cmux/ghostty/themes/Apple System Colors Light': 'palette = 4=#0869cb\nbackground = #feffff\nforeground = #010101\n' },
  })
  expect(await colorsLine($)).toBe("Theme colours: your terminal's (text #010101)")
})

test('over ssh, and in a terminal whose settings are not read, the theme keeps its own colours', async ($, on) => {
  const w = world(on, { setting: 'dark', config: () => 'foreground = #c4c4c4\n', env: { SSH_CONNECTION: '1 2 3 4' } })
  expect(await colorsLine($)).toBe(NOT_KNOWN)
  expect(w.reads).toBe(0)
})

test("under herdr, when the terminal in front has another background than the settings read, those colours are not used", async ($, on) => {
  world(on, {
    setting: 'auto', config: () => 'background = #1d1f21\nforeground = #c4c4c4\n', osc11: '\x1b]11;rgb:ffff/ffff/ffff\x1b\\',
    env: { TERM_PROGRAM: 'herdr', HERDR_ENV: '1', TERM: 'xterm-256color', GHOSTTY_RESOURCES_DIR: '/R', CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1' },
  })
  expect(await colorsLine($)).toBe(NOT_KNOWN)
})

test("a theme with no `terminal` part has no such line, and nothing reads the terminal's colours for it", async ($, on) => {
  const w = world(on, { setting: 'dark', config: () => 'foreground = #c4c4c4\n', stored: { 'theme-name': 'vscode' } })
  expect(await colorsLine($)).toBe(undefined)
  // The font is read from the same command: once.
  expect(w.reads).toBe(1)
})
