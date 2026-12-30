// The one call site of each `$` method the mod uses outside the hook bodies
// of register.tsx: the other modules call these wrappers. The `calls:` note
// of `claude plugin validate` names each method with the wrappers that call
// it (`via <name>`), and a method that a hook body calls itself with none;
// the validator cuts that note at about 1,000 characters, and the catalogue
// then can not read the footprint. So the names are short, and
// tests/footprint-sh-test.sh keeps the note at 850 characters at most. Each
// wrapper is a function declaration that spells the call `$.noun.method(...)`
// (the validator follows `$` into a declaration only), with the types of
// EngineInterface.
import type {
  AskOptions, CommandSpec, EngineInterface, FsBytes, FsReadBytesOptions, FsReadOptions, FsStatOptions, HttpInit, ImageBlitArgs, InvalidatableEventName,
  OpEventOf, PaneCloseArgs, PaneOpenArgs, ProcessRunInit, ProcessSpawnRequest, ResolveInput, ToastOptions, UiCopyArgs, UiLogOptions,
} from 'claude-code'

// The environment variables the mod reads. `$.env.get` takes a literal name
// (the validator lists them), so getenv has one call per name.
export type EnvName =
  | 'CLAUDE_CODE_IMAGE_THUMBNAILS' | 'CLAUDE_CODE_USE_ANTHROPIC_AWS' | 'CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD' | 'CLAUDE_CODE_USE_BEDROCK'
  | 'CLAUDE_CODE_USE_FOUNDRY' | 'CLAUDE_CODE_USE_MANTLE' | 'CLAUDE_CODE_USE_VERTEX' | 'DISABLE_GROWTHBOOK' | 'DISABLE_TELEMETRY' | 'DO_NOT_TRACK'
  | 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC' | 'CLAUDE_CODE_FORCE_TERMINAL_IMAGES' | 'CLAUDE_CODE_SESSION_KIND' | 'CLAUDE_CODE_TMPDIR'
  | 'CMUX_SOCKET_PATH' | 'CMUX_SURFACE_ID' | 'CMUX_WORKSPACE_ID' | 'COLORFGBG' | 'DISABLE_AUTOUPDATER' | 'DISABLE_UPDATES' | 'DISPLAY'
  | 'GHOSTTY_BIN_DIR' | 'GHOSTTY_RESOURCES_DIR' | 'HERDR_ENV' | 'HOME'
  | 'ITERM_PROFILE' | 'ITERM_SESSION_ID' | 'IUI_DEBUG' | 'IUI_FONT' | 'IUI_FORCE' | 'IUI_INLINE' | 'IUI_MODE' | 'KITTY_CONFIG_DIRECTORY' | 'KITTY_INSTALLATION_DIR' | 'KITTY_PID'
  | 'KITTY_WINDOW_ID' | 'LC_TERMINAL' | 'RIO_CONFIG_HOME' | 'SHELL' | 'SSH_CONNECTION' | 'SSH_TTY' | 'STY'
  | 'TERM' | 'TERM_PROGRAM' | 'TERM_PROGRAM_VERSION' | 'TMUX' | 'TYPST_FONT_PATHS' | 'WAYLAND_DISPLAY' | 'XDG_CONFIG_HOME' | 'XDG_CURRENT_DESKTOP' | 'ZDOTDIR'

export function delay($: EngineInterface, ms: number, fn: () => void) {
  return $.clock.after(ms, fn)
}

export function every($: EngineInterface, ms: number, fn: () => void) {
  return $.clock.every(ms, fn)
}

export function nowMs($: EngineInterface) {
  return $.clock.now()
}

export function cmd($: EngineInterface, command: CommandSpec) {
  return $.command.register(command)
}

export function runCmd($: EngineInterface, input: Parameters<EngineInterface['command']['run']>[0]) {
  return $.command.run(input)
}

export function cfgs($: EngineInterface) {
  return $.config.list()
}

export function getenv($: EngineInterface, name: EnvName): Promise<string | undefined> {
  switch (name) {
    case 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC': return $.env.get('CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC')
    case 'CLAUDE_CODE_FORCE_TERMINAL_IMAGES': return $.env.get('CLAUDE_CODE_FORCE_TERMINAL_IMAGES')
    case 'CLAUDE_CODE_IMAGE_THUMBNAILS': return $.env.get('CLAUDE_CODE_IMAGE_THUMBNAILS')
    case 'CLAUDE_CODE_USE_ANTHROPIC_AWS': return $.env.get('CLAUDE_CODE_USE_ANTHROPIC_AWS')
    case 'CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD': return $.env.get('CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD')
    case 'CLAUDE_CODE_USE_BEDROCK': return $.env.get('CLAUDE_CODE_USE_BEDROCK')
    case 'CLAUDE_CODE_USE_FOUNDRY': return $.env.get('CLAUDE_CODE_USE_FOUNDRY')
    case 'CLAUDE_CODE_USE_MANTLE': return $.env.get('CLAUDE_CODE_USE_MANTLE')
    case 'CLAUDE_CODE_USE_VERTEX': return $.env.get('CLAUDE_CODE_USE_VERTEX')
    case 'DISABLE_GROWTHBOOK': return $.env.get('DISABLE_GROWTHBOOK')
    case 'DISABLE_TELEMETRY': return $.env.get('DISABLE_TELEMETRY')
    case 'DO_NOT_TRACK': return $.env.get('DO_NOT_TRACK')
    case 'CLAUDE_CODE_SESSION_KIND': return $.env.get('CLAUDE_CODE_SESSION_KIND')
    case 'CLAUDE_CODE_TMPDIR': return $.env.get('CLAUDE_CODE_TMPDIR')
    case 'CMUX_SOCKET_PATH': return $.env.get('CMUX_SOCKET_PATH')
    case 'CMUX_SURFACE_ID': return $.env.get('CMUX_SURFACE_ID')
    case 'CMUX_WORKSPACE_ID': return $.env.get('CMUX_WORKSPACE_ID')
    case 'COLORFGBG': return $.env.get('COLORFGBG')
    case 'DISABLE_AUTOUPDATER': return $.env.get('DISABLE_AUTOUPDATER')
    case 'DISABLE_UPDATES': return $.env.get('DISABLE_UPDATES')
    case 'DISPLAY': return $.env.get('DISPLAY')
    case 'GHOSTTY_BIN_DIR': return $.env.get('GHOSTTY_BIN_DIR')
    case 'GHOSTTY_RESOURCES_DIR': return $.env.get('GHOSTTY_RESOURCES_DIR')
    case 'HERDR_ENV': return $.env.get('HERDR_ENV')
    case 'HOME': return $.env.get('HOME')
    case 'ITERM_PROFILE': return $.env.get('ITERM_PROFILE')
    case 'ITERM_SESSION_ID': return $.env.get('ITERM_SESSION_ID')
    case 'IUI_DEBUG': return $.env.get('IUI_DEBUG')
    case 'IUI_FONT': return $.env.get('IUI_FONT')
    case 'IUI_FORCE': return $.env.get('IUI_FORCE')
    case 'IUI_INLINE': return $.env.get('IUI_INLINE')
    case 'IUI_MODE': return $.env.get('IUI_MODE')
    case 'KITTY_CONFIG_DIRECTORY': return $.env.get('KITTY_CONFIG_DIRECTORY')
    case 'KITTY_INSTALLATION_DIR': return $.env.get('KITTY_INSTALLATION_DIR')
    case 'KITTY_PID': return $.env.get('KITTY_PID')
    case 'KITTY_WINDOW_ID': return $.env.get('KITTY_WINDOW_ID')
    case 'LC_TERMINAL': return $.env.get('LC_TERMINAL')
    case 'RIO_CONFIG_HOME': return $.env.get('RIO_CONFIG_HOME')
    case 'SHELL': return $.env.get('SHELL')
    case 'SSH_CONNECTION': return $.env.get('SSH_CONNECTION')
    case 'SSH_TTY': return $.env.get('SSH_TTY')
    case 'STY': return $.env.get('STY')
    case 'TERM': return $.env.get('TERM')
    case 'TERM_PROGRAM': return $.env.get('TERM_PROGRAM')
    case 'TERM_PROGRAM_VERSION': return $.env.get('TERM_PROGRAM_VERSION')
    case 'TMUX': return $.env.get('TMUX')
    case 'TYPST_FONT_PATHS': return $.env.get('TYPST_FONT_PATHS')
    case 'WAYLAND_DISPLAY': return $.env.get('WAYLAND_DISPLAY')
    case 'XDG_CONFIG_HOME': return $.env.get('XDG_CONFIG_HOME')
    case 'XDG_CURRENT_DESKTOP': return $.env.get('XDG_CURRENT_DESKTOP')
    case 'ZDOTDIR': return $.env.get('ZDOTDIR')
  }
}

export function exists($: EngineInterface, path: string) {
  return $.fs.exists(path)
}

export function ls($: EngineInterface, path?: string) {
  return $.fs.list(path)
}

// The overloads of `$.fs.read` (FsReadCall): text, or bytes with `{ as: 'bytes' }`.
export function cat($: EngineInterface, path: string): Promise<string>
export function cat($: EngineInterface, path: string, options: FsReadBytesOptions): Promise<FsBytes>
export function cat($: EngineInterface, path: string, options: FsReadOptions): Promise<string | FsBytes>
export function cat($: EngineInterface, path: string, options?: FsReadOptions): Promise<string | FsBytes> {
  return options ? $.fs.read(path, options) : $.fs.read(path)
}

export function stat($: EngineInterface, path: string, options?: FsStatOptions) {
  return $.fs.stat(path, options)
}

export function write($: EngineInterface, path: string, text: string) {
  return $.fs.write(path, text)
}

export function http($: EngineInterface, url: string, init?: HttpInit) {
  return $.http.fetch(url, init)
}

export function pluginRoot($: EngineInterface) {
  return $.plugin.root
}

export function exec($: EngineInterface, argv: readonly string[], init?: ProcessRunInit) {
  return $.process.run(argv, init)
}

export function spawn($: EngineInterface, request: ProcessSpawnRequest) {
  return $.process.spawn(request)
}

export function send($: EngineInterface, input: Parameters<EngineInterface['prompt']['submit']>[0]) {
  return $.prompt.submit(input)
}

export function cwd($: EngineInterface) {
  return $.session.cwd()
}

export function sid($: EngineInterface) {
  return $.session.id()
}

export function root($: EngineInterface) {
  return $.session.root()
}

export function ver($: EngineInterface) {
  return $.session.version()
}

export function surf($: EngineInterface) {
  return $.session.surfaces()
}

export function load($: EngineInterface, key: string) {
  return $.store.get(key)
}

export function save($: EngineInterface, key: string, value: unknown) {
  return $.store.set(key, value)
}

export function abort($: EngineInterface, input: OpEventOf['turn.abort']) {
  return $.turn.abort(input)
}

export function ask($: EngineInterface, question: string, options?: readonly string[] | AskOptions) {
  return $.ui.ask(question, options)
}

export function paint($: EngineInterface, args: ImageBlitArgs) {
  return $.ui.blit(args)
}

export function hide($: EngineInterface, pane: PaneCloseArgs) {
  return $.ui.close(pane)
}

export function copy($: EngineInterface, args: UiCopyArgs) {
  return $.ui.copy(args)
}

export function redraw($: EngineInterface, event: InvalidatableEventName) {
  return $.ui.invalidate(event)
}

export function log($: EngineInterface, text: string, options?: UiLogOptions) {
  return $.ui.log(text, options)
}

export function show($: EngineInterface, pane: PaneOpenArgs) {
  return $.ui.open(pane)
}

export function uiResolve<E extends ResolveInput>($: EngineInterface, e: E) {
  return $.ui.resolve(e)
}

export function uiSelection($: EngineInterface) {
  return $.ui.selection()
}

export function toast($: EngineInterface, text: string, options?: ToastOptions) {
  return $.ui.toast(text, options)
}
