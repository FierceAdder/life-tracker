// Turns the flat muscle outlines in body.json into a lit 3D figure, in plain WebGL.
// Every point of the outline is pushed out by how far it is from the edge, so limbs come out round and
// the trunk deep, and every muscle bulges a little on top. No 3D library and no model file.
import body from './body.json'

export type Levels = Record<string, number> // muscle id to brightness, 0 to 1

const BOX = 724, TALL = 1448        // the outlines are drawn in this box, the back one box to the right
const W = 362, H = 724, STEP = 3    // the height map, and how many of its points make one corner of the mesh
const SKIN = 26, REST = 52, LIT = 250 // greys: skin, a muscle not trained, one fully lit

type Side = { outline: Path2D; parts: [id: string, path: Path2D][]; left: number }
let sides: Side[] | null = null
const getSides = () => (sides ??= (['front', 'back'] as const).map((side, i) => ({
  left: i * BOX,
  outline: new Path2D(body[side].outline),
  parts: Object.entries(body[side].parts).map(([id, paths]) => [id, new Path2D((paths as string[]).join(' '))]),
})))

function canvas2d(w: number, h: number, left: number) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.setTransform(w / BOX, 0, 0, h / TALL, (-left * w) / BOX, 0)
  return ctx
}

/** Distance of every filled point to the nearest empty one, near enough (two sweeps, 1 and 1.41 steps). */
function depthOf(ctx: CanvasRenderingContext2D) {
  const alpha = ctx.getImageData(0, 0, W, H).data
  const d = new Float32Array(W * H)
  for (let i = 0; i < d.length; i++) d[i] = alpha[i * 4 + 3] > 127 ? 1e4 : 0
  const pass = (i: number, a: number, b: number, c: number, e: number) => {
    if (d[i]) d[i] = Math.min(d[i], d[a] + 1, d[b] + 1.41, d[c] + 1, d[e] + 1.41)
  }
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; pass(i, i - 1, i - W - 1, i - W, i - W + 1) }
  for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; pass(i, i + 1, i + W + 1, i + W, i + W - 1) }
  return d
}

function soften(z: Float32Array, radius: number, times: number) {
  const out = new Float32Array(z.length)
  for (let n = 0; n < times * 2; n++) {
    const across = n % 2 === 0
    const [lines, length, line, step] = across ? [H, W, W, 1] : [W, H, 1, W]
    for (let l = 0; l < lines; l++) {
      let sum = 0
      for (let i = -radius; i < length; i++) {
        if (i + radius < length) sum += z[l * line + (i + radius) * step]
        if (i - radius - 1 >= 0) sum -= z[l * line + (i - radius - 1) * step]
        if (i >= 0) out[l * line + i * step] = sum / (2 * radius + 1)
      }
    }
    z.set(out)
  }
  return z
}

/** How far the body stands out at every point, in the units of the height map. */
function relief({ outline, parts, left }: Side) {
  const whole = canvas2d(W, H, left)
  whole.fill(outline)
  for (const [, path] of parts) whole.fill(path)
  const muscles = canvas2d(W, H, left)
  for (const [id, path] of parts) if (id !== 'head' && id !== 'hair') muscles.fill(path)
  const z = depthOf(whole).map(d => 6.4 * Math.sqrt(d))
  const mask = depthOf(whole)
  soften(z, 5, 3)
  const bulge = soften(depthOf(muscles).map(d => 5.5 * Math.sqrt(Math.min(d, 16) / 16)), 1, 2)
  for (let i = 0; i < z.length; i++) z[i] = mask[i] ? z[i] * Math.min(1, mask[i] / 5) + bulge[i] : 0
  return { z, mask: whole }
}

const VERTEX = `#version 300 es
in vec3 at; uniform vec2 turn; uniform vec2 fit; uniform vec2 shift; uniform float flip; out vec2 uv;
void main() {
  uv = at.xy;
  vec3 p = vec3((at.x - .5) * .5 * flip, .5 - at.y, at.z * flip);
  float c = cos(turn.x), s = sin(turn.x), a = cos(turn.y), b = sin(turn.y);
  p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
  p = vec3(p.x, p.y * a - p.z * b, p.z * a + p.y * b);
  float w = 1. - p.z * .35;
  gl_Position = vec4(p.xy * fit + shift * w, -p.z * .8, w);
}`
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv; uniform sampler2D paint; uniform sampler2D shape; uniform vec2 turn; uniform float flip; uniform bool pick; out vec4 color;
void main() {
  vec4 s = texture(shape, uv);
  if (s.a < .35) discard;
  if (pick) { color = vec4(uv, flip * .5 + .5, 1.); return; }
  vec3 n = normalize(s.xyz * 2. - 1.); n.xz *= flip;
  float c = cos(turn.x), q = sin(turn.x), a = cos(turn.y), b = sin(turn.y);
  n = vec3(n.x * c + n.z * q, n.y, n.z * c - n.x * q);
  n = vec3(n.x, n.y * a - n.z * b, n.z * a + n.y * b);
  float grey = texture(paint, uv).r;
  float key = max(dot(n, normalize(vec3(-.5, .65, .75))), 0.);
  float fill = max(dot(n, normalize(vec3(.8, .1, .5))), 0.);
  float rim = pow(1. - max(n.z, 0.), 2.6) * smoothstep(.0, .5, abs(n.y) + abs(n.x) * step(0., n.z));
  float shine = pow(max(dot(n, normalize(vec3(-.3, .45, 1.))), 0.), 26.);
  float v = grey * (.3 + .82 * key + .22 * fill) + rim * .2 + shine * (.05 + grey * .16);
  float alpha = smoothstep(.35, .7, s.a);
  color = vec4(vec3(min(v, 1.)) * alpha, alpha);
}`

export interface Figure {
  /** `views` draws the figure once for each angle, side by side. */
  draw(views: number[], tilt: number): void
  paint(levels: Levels): void
  /** The muscle at a point of the canvas, in CSS pixels. */
  at(x: number, y: number, view: number, tilt: number): string | null
  free(): void
}

/** Null when the browser has no WebGL; then BodyMap shows the flat outlines. */
export function createFigure(canvas: HTMLCanvasElement): Figure | null {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.bindAttribLocation(program, 0, 'at')
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  const u = Object.fromEntries(['turn', 'fit', 'shift', 'flip', 'pick', 'paint', 'shape'].map(n => [n, gl.getUniformLocation(program, n)]))
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
  gl.uniform1i(u.paint, 0)
  gl.uniform1i(u.shape, 1)

  const texture = () => {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    return t
  }

  const meshes = getSides().map((side, index) => {
    const { z, mask } = relief(side)
    const covered = mask.getImageData(0, 0, W, H).data
    // Which way every point faces, for the light, with the edge of the body in the alpha.
    const shape = new Uint8Array(W * H * 4)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x
      const dx = (z[y * W + Math.min(W - 1, x + 1)] - z[y * W + Math.max(0, x - 1)]) / 2
      const dy = (z[Math.min(H - 1, y + 1) * W + x] - z[Math.max(0, y - 1) * W + x]) / 2
      const l = Math.hypot(dx, dy, 1)
      shape[i * 4] = (-dx / l) * 127 + 128
      shape[i * 4 + 1] = (dy / l) * 127 + 128
      shape[i * 4 + 2] = (1 / l) * 127 + 128
      shape[i * 4 + 3] = covered[i * 4 + 3]
    }
    // Just outside the edge, face the way the edge does, or a bright seam shows where front and back meet.
    for (let n = 0, inside = z.map(v => +(v > 0)); n < 4; n++) {
      const grown = inside.slice()
      for (let i = W; i < W * (H - 1); i++) {
        if (inside[i]) continue
        const next = [i - 1, i + 1, i - W, i + W].find(j => inside[j])
        if (next === undefined) continue
        for (let c = 0; c < 3; c++) shape[i * 4 + c] = shape[next * 4 + c]
        grown[i] = 1
      }
      inside = grown
    }
    const cols = Math.floor((W - 1) / STEP) + 1, rows = Math.floor((H - 1) / STEP) + 1
    const corners = new Float32Array(cols * rows * 3)
    const faces: number[] = []
    const inside = (c: number, r: number) => z[r * STEP * W + c * STEP] > 0
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      corners.set([(c * STEP) / W, (r * STEP) / H, z[r * STEP * W + c * STEP] / H], (r * cols + c) * 3)
      if (r && c && (inside(c, r) || inside(c - 1, r) || inside(c, r - 1) || inside(c - 1, r - 1))) {
        const i = r * cols + c
        faces.push(i, i - 1, i - cols, i - 1, i - cols - 1, i - cols)
      }
    }
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(faces), gl.STATIC_DRAW)
    const shapeTexture = texture()
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, shape)
    gl.generateMipmap(gl.TEXTURE_2D)
    return { side, vao, count: faces.length, shape: shapeTexture, paint: texture(), ink: canvas2d(512, 1024, side.left), flip: index ? -1 : 1 }
  })

  function render(views: number[], tilt: number, picking: boolean) {
    const { width, height } = canvas
    gl!.viewport(0, 0, width, height)
    gl!.clearColor(0, 0, 0, 0)
    gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT)
    gl!.uniform1i(u.pick, picking ? 1 : 0)
    // The figure is half as wide as it is tall; it fills the height, or the width if that is what runs out.
    const tall = Math.min(1.9, ((width / views.length) * 2 * 1.9) / height)
    gl!.uniform2f(u.fit, (tall * height) / width, tall)
    views.forEach((angle, i) => {
      gl!.uniform2f(u.turn, angle, tilt)
      gl!.uniform2f(u.shift, ((i + .5) / views.length) * 2 - 1, 0)
      for (const m of meshes) {
        gl!.uniform1f(u.flip, m.flip)
        gl!.activeTexture(gl!.TEXTURE0)
        gl!.bindTexture(gl!.TEXTURE_2D, m.paint)
        gl!.activeTexture(gl!.TEXTURE1)
        gl!.bindTexture(gl!.TEXTURE_2D, m.shape)
        gl!.bindVertexArray(m.vao)
        gl!.drawElements(gl!.TRIANGLES, m.count, gl!.UNSIGNED_INT, 0)
      }
    })
  }

  return {
    draw: (views, tilt) => render(views, tilt, false),
    paint(levels) {
      gl.activeTexture(gl.TEXTURE0)
      for (const { side, ink, paint } of meshes) {
        ink.fillStyle = `rgb(${SKIN} ${SKIN} ${SKIN})`
        ink.fillRect(side.left, 0, BOX, TALL)
        for (const [id, path] of side.parts) {
          const muscle = id in levels
          const grey = muscle ? REST + (LIT - REST) * levels[id] : SKIN + 14
          ink.fillStyle = `rgb(${grey} ${grey} ${grey})`
          ink.fill(path)
        }
        gl.bindTexture(gl.TEXTURE_2D, paint)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ink.canvas)
        gl.generateMipmap(gl.TEXTURE_2D)
      }
    },
    at(x, y, view, tilt) {
      render([view], tilt, true)
      const scale = canvas.width / canvas.clientWidth
      const px = new Uint8Array(4)
      gl.readPixels(Math.round(x * scale), Math.round(canvas.height - y * scale), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      render([view], tilt, false)
      if (!px[3]) return null
      const { side, ink } = meshes[px[2] > 127 ? 0 : 1]
      ink.save()
      ink.resetTransform()
      const hit = side.parts.find(([, path]) => ink.isPointInPath(path, side.left + (px[0] / 255) * BOX, (px[1] / 255) * TALL))
      ink.restore()
      return hit?.[0] ?? null
    },
    free() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}
