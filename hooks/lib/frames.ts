// A page ready for picture select's frames (blit.ts): its pixels, the
// cells' pixel edges and the deflate piece of each plain cell row (png.ts),
// made at once (framesOf) or in steps (framesSteps, for pagecache.ts).
// Pure: no hooks call here.
import type { IuiTheme } from '../../types'
import { chunk, concat, decodeSteps, headOf, pixelPiece, pixelsOf, tailOf, type Piece, type Rgba } from './png'
import type { SelRow } from './select'
import type { ThemeSelection } from './themes'
import { reverseBands } from './flip'

export type Rgb = readonly [number, number, number]

// The theme's selection colour of the mode, else VS Code's.
export const selectColor = (mode: IuiTheme, own?: ThemeSelection) => own?.[mode] ?? (mode === 'light' ? '#add6ff' : '#264f78')
export const rgbOf = (hex: string): Rgb => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb

// The pixel edges of `cells` cells over `px` pixels: cell i is pixels
// edges[i] to edges[i + 1] (exclusive). Each edge is rounded once, so the
// cells tile the picture with no gap or overlap, whatever the ratio.
export function edgesOf(px: number, cells: number): number[] {
  return Array.from({ length: cells + 1 }, (_, i) => Math.round((i * px) / cells))
}

// One channel of a page pixel of alpha `a` over the opaque colour channel `c`.
export const over = (p: number, a: number, c: number) => Math.floor((p * a + c * (255 - a) + 127) / 255)

// The pixels of rows y0 to y1 (exclusive) of `img`, those from x0 to x1
// (exclusive) over the colour. A pixel like the last one, and a row like the
// one above it, are not mixed again.
export function bandOf(img: Rgba, y0: number, y1: number, x0: number, x1: number, color: Rgb): Int32Array {
  const { width } = img
  const px = pixelsOf(img.data)
  const out = px.slice(y0 * width, y1 * width)
  if (x1 <= x0) return out
  const [r, g, b] = color
  let from = 0
  let to = 0
  // The row above, as it is in the page.
  let above: Int32Array | null = null
  for (let y = 0; y < y1 - y0; y++) {
    const o = y * width
    const row = px.subarray((y0 + y) * width, (y0 + y + 1) * width)
    let x = x0
    if (above) while (x < x1 && row[x] === above[x]) x++
    // The start of the row that is the same as above.
    if (x > x0) out.copyWithin(o + x0, o - width + x0, o - width + x)
    for (; x < x1; x++) {
      const p = row[x]!
      if (p !== from) {
        const a = p >>> 24
        from = p
        to = a === 255 ? p : over(p & 255, a, r) | (over((p >>> 8) & 255, a, g) << 8) | (over((p >>> 16) & 255, a, b) << 16) | (255 << 24)
      } else if (!to) to = r | (g << 8) | (b << 16) | (255 << 24)
      out[o + x] = to
    }
    above = row
  }
  return out
}

// A piece with its IDAT chunk (the CRC is made once).
export type Chunked = { piece: Piece; chunk: Uint8Array }
const chunked = (px: Int32Array, width: number): Chunked => {
  const piece = pixelPiece(px, width)
  return { piece, chunk: chunk('IDAT', piece.bytes) }
}

// A decoded page ready for frames: its pixels, the cells' pixel edges, the
// plain row pieces, and the tinted ones made so far. `flip`: a page stored
// for flip mode (flip.ts): its pixels are in order, its frames' row pieces go
// in reverse order.
export type Frames = { img: Rgba; xs: number[]; ys: number[]; color: Rgb; head: Uint8Array; plain: Chunked[]; tint: (Chunked | undefined)[]; flip?: boolean }

export function framesOf(img: Rgba, box: { columns: number; rows: number }, color: Rgb): Frames {
  const steps = framesFrom(img, box, color)
  for (;;) {
    const got = steps.next()
    if (got.done) return got.value
  }
}

// The same Frames from a PNG's bytes, in steps: the decode's (decodeSteps),
// then a yield after each plain row piece. The Frames are yielded once they
// can make frames; the steps after it make the tinted piece of each row.
// `box.flip`: the PNG is stored for flip mode, so its bands are put back in
// order first (a page drawn at another box keeps them: no frames fit it).
export function* framesSteps(png: Uint8Array, box: { columns: number; rows: number; flip?: boolean }, color: Rgb): Generator<Frames | undefined, Frames, void> {
  const img = yield* decodeSteps(png)
  const flip = !!box.flip && reverseBands(img, box.rows)
  const f = yield* framesFrom(img, box, color, flip)
  yield f
  for (let r = 0; r < box.rows; r++) {
    if (!f.tint[r]) {
      const band = bandOf(img, f.ys[r]!, f.ys[r + 1]!, 0, img.width, color)
      yield
      f.tint[r] ??= chunked(band, img.width)
    }
    yield
  }
  return f
}

function* framesFrom(img: Rgba, box: { columns: number; rows: number }, color: Rgb, flip = false): Generator<undefined, Frames, void> {
  const xs = edgesOf(img.width, box.columns)
  const ys = edgesOf(img.height, box.rows)
  const plain: Chunked[] = []
  for (let r = 0; r < box.rows; r++) {
    plain.push(chunked(bandOf(img, ys[r]!, ys[r + 1]!, 0, 0, color), img.width))
    yield
  }
  return { img, xs, ys, color, head: headOf(img.width, img.height), plain, tint: [], ...(flip ? { flip } : {}) }
}

// The bytes a page's Frames hold (the pixels and the pieces).
export const bytesOf = (f: Frames) => f.img.data.length + [...f.plain, ...f.tint].reduce((n, p) => n + (p ? p.chunk.length + p.piece.bytes.length : 0), 0)

// The time a frame makes tinted rows for (a hooks slice stays short): the
// rows past it are drawn plain, and made by a later frame or the build.
export const TINT_MS = 6

// The frame PNG of a page with `rows` selected (cells x0 to x1, inclusive).
export function frameOf(f: Frames, rows: readonly SelRow[]): Uint8Array {
  return frameNow(f, rows, Infinity).png
}

// The same, making tinted rows for `budgetMs` at most (one at least);
// `isWhole` false when a selected row is drawn plain for now.
export function frameNow(f: Frames, rows: readonly SelRow[], budgetMs = TINT_MS, now = () => performance.now()): { png: Uint8Array; isWhole: boolean } {
  const columns = f.xs.length - 1
  const at = new Map(rows.map(r => [r.row, r]))
  const t0 = now()
  let isWhole = true
  let made = 0
  const parts = f.plain.map((plain, r) => {
    const sel = at.get(r)
    if (!sel || sel.x1 < sel.x0) return plain
    const [y0, y1] = [f.ys[r]!, f.ys[r + 1]!]
    if (sel.x0 <= 0 && sel.x1 >= columns - 1) {
      const tint = f.tint[r]
      if (tint) return tint
      if (made && now() - t0 >= budgetMs) {
        isWhole = false
        return plain
      }
      made++
      return (f.tint[r] = chunked(bandOf(f.img, y0, y1, 0, f.img.width, f.color), f.img.width))
    }
    return chunked(bandOf(f.img, y0, y1, f.xs[Math.max(0, sel.x0)]!, f.xs[Math.min(columns, sel.x1 + 1)]!, f.color), f.img.width)
  })
  if (f.flip) parts.reverse()
  return { png: concat([f.head, ...parts.map(p => p.chunk), tailOf(parts.map(p => p.piece))]), isWhole }
}

