// The ground around the walk, drawn with WebGL: real heights, contours every 20 metres, the lake, snow on the tops and an autumn sun with real shadows.
import { clamp, mix, hillColour } from './walk.js';

const LIFT = 1.12; // Mountains need little help to look tall.

const GROUND_V = `#version 300 es
in vec3 p; in vec2 n; uniform mat4 m; out vec3 w; out vec3 nn; out float h;
void main(){ w=p; h=p.y; nn=vec3(n.x, 1.0, n.y); gl_Position=m*vec4(p,1.); }`;
const GROUND_F = `#version 300 es
precision highp float; precision highp sampler2D;
in vec3 w; in vec3 nn; in float h; out vec4 o;
uniform sampler2D heights; uniform vec2 span; uniform vec3 sun; uniform vec3 light; uniform vec3 shade; uniform vec3 low; uniform vec3 high; uniform vec3 line;
uniform vec3 eye; uniform vec3 haze; uniform vec3 glow; uniform vec3 zenith; uniform float lift; uniform int steps; uniform float night; uniform sampler2D water; uniform vec4 words; uniform sampler2D photo; uniform float real;
vec3 sky(vec3 d){ float up=clamp(d.y*2.2,0.,1.); vec3 c=mix(haze,zenith,pow(up,.7)); float s=max(dot(d,normalize(sun)),0.); return mix(c,glow,min(1.,pow(s,8.)*.42+pow(s,90.)*.4)*(1.-night)); }
float rule(float v){ float w2=fwidth(v); float f=abs(fract(v-.5)-.5)/max(w2,1e-5); return (1.-clamp(f-.25,0.,1.))*(1.-smoothstep(.25,.6,w2)); }
void main(){
  vec3 n=normalize(nn); float m=h/lift*1000.;
  float lit=max(dot(n,sun),0.);
  float seen=1.;
  if(lit>0. && sun.y>0.){
    vec3 q=w+n*.006; float d=.03;
    for(int i=0;i<steps;i++){ vec3 a=q+sun*d; vec2 uv=a.xz/span+.5; if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)break;
      float gap=a.y-texture(heights,uv).r*lift/1000.; seen=min(seen,clamp(gap*18./sqrt(d)+.55,0.,1.)); if(seen<=0.)break; d*=steps>20?1.14:1.27; d+=.012; }
  }
  vec3 base=mix(low,high,smoothstep(1100.,2300.,m));
  // The aerial photo, with its own shadows softened, as the sun here is somewhere else.
  vec3 pic=pow(texture(photo,w.xz/span+.5).rgb,vec3(.74))*1.1; base=mix(base,pic,real);
  vec3 c=base*(shade*(.80+.24*n.y)+light*(1.-exp(-lit*1.9))*seen*.62);
  // Bare rock where it's steep, so that the faces stand out from the snow and the sky.
  float rock=smoothstep(1700.,2300.,m)*(1.-smoothstep(.5,.74,n.y)); c*=mix(vec3(1.),vec3(.60,.63,.78),rock*(1.-real));
  float snow=smoothstep(2650.,3150.,m+(n.y-.7)*700.)*smoothstep(.42,.68,n.y)*(1.-.6*real);
  c=mix(c,shade*(.95+.2*n.y)+light*(1.-exp(-lit*2.2))*seen*.62,snow);
  float far=length(w-eye);
  float thin=rule(m/20.)*.3*(1.-smoothstep(2.5,5.5,far)), bold=rule(m/100.)*.55*(1.-smoothstep(5.,9.,far));
  // Hazier and with fainter lines behind the words, so that they're easy to read.
  vec2 at=gl_FragCoord.xy*words.xy; float behind=words.z>.5?smoothstep(.5,.62,at.y):1.-smoothstep(.36,.6,at.x); behind=max(behind,smoothstep(.86,.97,at.y)*.75*real); behind*=words.w;
  c=mix(c,line,max(thin,bold)*(1.-snow*.55)*(1.-behind*.8)*(1.-real*.55));
  vec3 dir=normalize(w-eye);
  float wet=smoothstep(.4,.6,texture(water,w.xz/span+.5).r)*(1.-smoothstep(1576.5,1580.,m));
  if(wet>0.){ vec3 up=vec3(0.,1.,0.), r=reflect(dir,up); float glance=pow(1.-max(dot(-dir,up),0.),3.);
    vec3 deep=mix(vec3(.10,.50,.66),vec3(.07,.10,.30),night)*(.45+.55*shade+light*seen*.25); c=mix(c,mix(deep,sky(r),.12+.55*glance),wet); }
  float edge=smoothstep(4.5,5.95,length(w.xz*vec2(.9,1.)));
  float air=1.-exp(-pow(far*.062,1.8));
  c=mix(c,mix(haze,zenith,mix(.25,.1,real)),behind*mix(.26,.68,real));
  o=vec4(mix(c,sky(vec3(dir.x,max(dir.y,0.),dir.z)),clamp(max(edge,air*.85),0.,1.)),1.);
}`;
const SKY_V = `#version 300 es
in vec2 p; uniform mat4 inv; out vec3 d;
void main(){ vec4 a=inv*vec4(p,1.,1.), b=inv*vec4(p,-1.,1.); d=a.xyz/a.w-b.xyz/b.w; gl_Position=vec4(p,.9999,1.); }`;
const SKY_F = `#version 300 es
precision highp float; in vec3 d; out vec4 o;
uniform vec3 sun; uniform vec3 haze; uniform vec3 glow; uniform vec3 zenith; uniform float night;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){ vec3 v=normalize(d); float up=clamp(v.y*2.2,0.,1.); vec3 c=mix(haze,zenith,pow(up,.7));
  float s=max(dot(v,normalize(sun)),0.); c=mix(c,glow,min(1.,pow(s,8.)*.42+pow(s,90.)*.4)*(1.-night)); c=mix(c,vec3(1.,.96,.88),smoothstep(.99955,.9997,s)*(1.-night)*step(-.01,v.y));
  if(night>.02&&v.y>0.){ vec2 g=vec2(atan(v.x,v.z)*90.,asin(v.y)*90.); vec2 cell=floor(g); float r=hash(cell); vec2 at=vec2(hash(cell+3.1),hash(cell+7.7))*.7+.15;
    float star=smoothstep(.09*fract(r*91.)+.03,.0,length(fract(g)-at))*step(.86,r); c+=star*night*vec3(.86,.9,1.)*smoothstep(0.,.25,v.y); }
  o=vec4(c+(hash(gl_FragCoord.xy)-.5)/255.,1.); }`;
const LINE_V = `#version 300 es
in vec3 a; in vec3 b; in vec2 s; in vec3 colour; in float along; uniform mat4 m; uniform vec2 screen; uniform float wide; out vec3 c; out float at; out float side;
void main(){ vec4 p=m*vec4(a,1.), q=m*vec4(b,1.); vec2 u=normalize((q.xy/q.w-p.xy/p.w)*screen+vec2(1e-5)); vec2 k=vec2(-u.y,u.x)*s.x*wide/screen;
  p.xy+=k*p.w; p.z-=.0009*p.w; gl_Position=p; c=colour; at=along; side=s.x; }`;
const LINE_F = `#version 300 es
precision highp float; in vec3 c; in float at; in float side; uniform float done; uniform float alpha; uniform float casing; out vec4 o;
void main(){ float a=alpha*(1.-smoothstep(.8,1.,abs(side))); if(casing>.5){ o=vec4(1.,1.,1.,a*.9); return; }
  if(at<done){ float dot1=abs(fract(at*260.)-.5); o=vec4(1.,.541,.239,a*(1.-.55*smoothstep(.28,.4,dot1))); } else o=vec4(c,a); }`;

function build(gl, v, f) {
  const p = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
    const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u, a: n => gl.getAttribLocation(p, n) };
}

const rgb = v => [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255];
// The light through the day: hours (moved to an early October day from the midwinter one it was drawn for), then the sky overhead, the horizon, the sun's glow and light, the shade, and the ground's colours.
const DAY = [
  [12.0, 0x6b98e6, 0xc3d6f5, 0xfff0d2, 0xffe9c8, 0x93a3d6, 0xc2cbe9, 0xf4efe8, 0x3345a8, 0],
  [13.6, 0x7199e2, 0xd6dcf0, 0xffe4b8, 0xffdcae, 0x8d9ad0, 0xc5cbe6, 0xf6f1ea, 0x3345a8, 0],
  [14.8, 0x7f97dc, 0xf9dcc0, 0xffc07a, 0xffc48c, 0x7f86c4, 0xb9bfe0, 0xf4e9e0, 0x35409c, 0],
  [15.6, 0x8f93d2, 0xffc79a, 0xffa35c, 0xffa566, 0x6167a8, 0x9a9cce, 0xe9d3cc, 0x2a3180, 0.05],
  [16.2, 0x262c6e, 0xc56f7c, 0xff6a3d, 0x9a5f86, 0x41477f, 0x5d62a0, 0xa793b0, 0x1b2058, 0.5],
  [17.2, 0x0a0e26, 0x232b62, 0x000000, 0x30386e, 0x2a3160, 0x39407a, 0x555c96, 0x8793f0, 1],
].map(r => [r[0] + 3.17, ...r.slice(1, 9).map(rgb), r[9]]);

function dayAt(hour) {
  let i = DAY.findIndex(r => hour < r[0]);
  if (i <= 0) i = i === 0 ? 1 : DAY.length - 1;
  const a = DAY[i - 1], b = DAY[i], f = clamp((hour - a[0]) / (b[0] - a[0]));
  return a.map((v, k) => Array.isArray(v) ? v.map((x, j) => mix(x, b[k][j], f)) : mix(v, b[k], f));
}

/** The sun over Kandersteg in early October, in summer time: it sets just south of west. */
function sunAt(hour) {
  const turn = (hour - 13.3) * 15 * Math.PI / 180, lat = 46.5 * Math.PI / 180, dec = -4 * Math.PI / 180;
  const up = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(turn);
  const east = -Math.cos(dec) * Math.sin(turn), north = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(turn);
  const v = [east, up + 0.012, -north], l = Math.hypot(...v);
  return v.map(x => x / l);
}

const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function invert(m) {
  const a = Array.from({ length: 4 }, (_, r) => [m[r], m[4 + r], m[8 + r], m[12 + r], ...[0, 1, 2, 3].map(c => +(c === r))]);
  for (let i = 0; i < 4; i++) {
    let k = i; for (let r = i; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[k][i])) k = r;
    [a[i], a[k]] = [a[k], a[i]];
    const d = a[i][i]; a[i] = a[i].map(v => v / d);
    for (let r = 0; r < 4; r++) if (r !== i) { const f = a[r][i]; a[r] = a[r].map((v, c) => v - f * a[i][c]); }
  }
  const o = new Float32Array(16); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = a[r][4 + c]; return o;
}

export class Terrain {
  constructor(canvas, walk, raw) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no WebGL');
    this.canvas = canvas; this.walk = walk;
    const [w, h] = walk.size, [west, south, east, north] = walk.bounds, middle = (south + north) / 2;
    this.kmX = (east - west) * 111.32 * Math.cos(middle * Math.PI / 180); this.kmZ = (north - south) * 111.2;
    const H = this.H = Float32Array.from(raw, v => v / 10); this.w = w; this.h = h;
    this.isSmall = Math.min(innerWidth, innerHeight) < 600;
    const skip = this.isSmall ? 2 : 1, cols = Math.floor((w - 1) / skip) + 1, rows = Math.floor((h - 1) / skip) + 1;
    const data = new Float32Array(cols * rows * 5), dx = this.kmX / (w - 1), dz = this.kmZ / (h - 1);
    const at = (x, y) => H[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)] * LIFT / 1000;
    let k = 0;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = i * skip, y = j * skip;
      data[k++] = (x / (w - 1) - 0.5) * this.kmX; data[k++] = at(x, y); data[k++] = (y / (h - 1) - 0.5) * this.kmZ;
      data[k++] = (at(x - 1, y) - at(x + 1, y)) / (2 * dx); data[k++] = (at(x, y - 1) - at(x, y + 1)) / (2 * dz);
    }
    const index = new Uint32Array((cols - 1) * (rows - 1) * 6); k = 0;
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i; index.set([a, a + cols, a + 1, a + 1, a + cols, a + cols + 1], k); k += 6; }
    this.count = index.length;

    this.ground = build(gl, GROUND_V, GROUND_F); this.sky = build(gl, SKY_V, SKY_F); this.line = build(gl, LINE_V, LINE_F);
    const fill = (kind, d) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, d, gl.STATIC_DRAW); };
    const attribute = (prog, name, size, stride, offset) => { const l = prog.a(name); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, offset * 4); };
    this.groundV = gl.createVertexArray(); gl.bindVertexArray(this.groundV); fill(gl.ARRAY_BUFFER, data); fill(gl.ELEMENT_ARRAY_BUFFER, index);
    attribute(this.ground, 'p', 3, 5, 0); attribute(this.ground, 'n', 2, 5, 3);
    this.skyV = gl.createVertexArray(); gl.bindVertexArray(this.skyV); fill(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3])); attribute(this.sky, 'p', 2, 2, 0);

    // Each piece of the route is a flat strip that always faces the screen.
    const n = walk.n, points = walk.route.map(p => this.world(p[0], p[1], 7)), strip = [];
    for (let i = 0; i < n; i++) {
      const a = points[i], b = points[i + 1], c = hillColour(walk.slope(i / n)).map(v => v / 255), d = hillColour(walk.slope((i + 1) / n)).map(v => v / 255), on = b.map((v, q) => v * 2 - a[q]);
      const A = s => [...a, ...b, s, 0, ...c, i / n], B = s => [...b, ...on, s, 0, ...d, (i + 1) / n];
      strip.push(...A(-1), ...A(1), ...B(-1), ...B(-1), ...A(1), ...B(1));
    }
    this.lineCount = strip.length / 12;
    this.lineV = gl.createVertexArray(); gl.bindVertexArray(this.lineV); fill(gl.ARRAY_BUFFER, new Float32Array(strip));
    attribute(this.line, 'a', 3, 12, 0); attribute(this.line, 'b', 3, 12, 3); attribute(this.line, 's', 2, 12, 6); attribute(this.line, 'colour', 3, 12, 8); attribute(this.line, 'along', 1, 12, 11);

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, H);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    // The lake, drawn flat from its real outline.
    const flat = document.createElement('canvas'), c = flat.getContext('2d'); flat.width = flat.height = 1024; c.fillStyle = '#fff'; c.beginPath();
    for (const [lon, lat] of walk.water) c.lineTo((lon - west) / (east - west) * 1024, (north - lat) / (north - south) * 1024);
    c.fill(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, flat);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    gl.activeTexture(gl.TEXTURE0);
    this.real = 0; // how much of the photo shows, once it has loaded
    this.sharpness = this.isSmall ? 1.5 : 1.75; this.slow = 0;
  }

  /** Drapes an aerial photo of exactly this area over the ground. */
  drape(image) {
    const gl = this.gl, sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.activeTexture(gl.TEXTURE0); this.draped = performance.now();
  }

  /** Metres above the sea. */
  height(lon, lat) {
    const [west, south, east, north] = this.walk.bounds, x = clamp((lon - west) / (east - west)) * (this.w - 1.001), y = clamp((north - lat) / (north - south)) * (this.h - 1.001);
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, H = this.H, w = this.w;
    return mix(mix(H[j * w + i], H[j * w + i + 1], f), mix(H[(j + 1) * w + i], H[(j + 1) * w + i + 1], f), g);
  }

  world(lon, lat, above = 0) {
    const [west, south, east, north] = this.walk.bounds;
    return [((lon - west) / (east - west) - 0.5) * this.kmX, (this.height(lon, lat) + above) * LIFT / 1000, ((north - lat) / (north - south) - 0.5) * this.kmZ];
  }

  resize() {
    const scale = Math.min(devicePixelRatio || 1, this.sharpness), w = Math.round(this.canvas.clientWidth * scale), h = Math.round(this.canvas.clientHeight * scale);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }

  /** @param view {target, azimuth, pitch, distance}: where to look, which way, how steeply down and from how far. */
  draw(view, hour, done) {
    const gl = this.gl, began = performance.now();
    this.resize();
    const W = this.canvas.width, Hh = this.canvas.height, a = view.azimuth * Math.PI / 180, t = view.target, spot = [t[0], t[1] + 0.12, t[2]];
    const place = pitch => {
      const p = pitch * Math.PI / 180, back = [-Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)], e = this.eye = t.map((v, i) => v + back[i] * view.distance);
      // Never under a hill.
      const under = this.H[clamp(Math.round((e[2] / this.kmZ + 0.5) * (this.h - 1)), 0, this.h - 1) * this.w + clamp(Math.round((e[0] / this.kmX + 0.5) * (this.w - 1)), 0, this.w - 1)] * LIFT / 1000;
      e[1] = Math.max(e[1], under + 0.09);
      return this.sees(spot);
    };
    // Rises just enough to look over a hill in the way.
    if (!place(view.pitch)) {
      let low = view.pitch, high = low;
      while (high < 75) { high += 4; if (place(high)) break; low = high; }
      for (let i = 0; i < 6; i++) { const middle = (low + high) / 2; if (place(middle)) high = middle; else low = middle; }
      place(high);
    }
    const eye = this.eye;
    const f = t.map((v, i) => v - eye[i]), fl = Math.hypot(...f), z = f.map(v => -v / fl), xl = Math.hypot(z[2], z[0]), x = [z[2] / xl, 0, -z[0] / xl], y = [z[1] * x[2], z[2] * x[0] - z[0] * x[2], -z[1] * x[0]];
    const dot = v => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2];
    const look = new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x), -dot(y), -dot(z), 1]);
    const aspect = W / Hh, tall = 1 / Math.tan((aspect < 0.8 ? 50 : 36) * Math.PI / 360), near = 0.03, far = 24;
    // `shift` moves everything sideways or up, to leave room for what's in front.
    const lens = new Float32Array([tall / aspect, 0, 0, 0, 0, tall, 0, 0, -view.shift[0], -view.shift[1], (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
    const m = this.matrix = mul(lens, look), day = dayAt(hour), sun = sunAt(hour), night = day[9];
    // After sunset the last light still comes from low in the west.
    const light = [...sun]; if (light[1] < 0.03) { light[1] = 0.03; const l = Math.hypot(...light); light.forEach((v, i) => light[i] = v / l); }
    gl.viewport(0, 0, W, Hh); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    const skies = u => { gl.uniform3fv(u.sun, sun); gl.uniform3fv(u.zenith, day[1]); gl.uniform3fv(u.haze, day[2]); gl.uniform3fv(u.glow, day[3]); gl.uniform1f(u.night, night); };
    let u = this.sky.u; gl.useProgram(this.sky.p); gl.depthMask(false); skies(u); gl.uniformMatrix4fv(u.inv, false, invert(m)); gl.bindVertexArray(this.skyV); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
    u = this.ground.u; gl.useProgram(this.ground.p); skies(u); gl.uniform3fv(u.sun, light);
    gl.uniformMatrix4fv(u.m, false, m); gl.uniform2f(u.span, this.kmX, this.kmZ); gl.uniform3fv(u.light, day[4]); gl.uniform3fv(u.shade, day[5]); gl.uniform3fv(u.low, day[6]); gl.uniform3fv(u.high, day[7]); gl.uniform3fv(u.line, day[8]);
    gl.uniform3fv(u.eye, eye); gl.uniform1f(u.lift, LIFT); gl.uniform1i(u.steps, this.isSmall ? 13 : 26); gl.uniform1i(u.heights, 0); gl.uniform1i(u.water, 1); gl.uniform1i(u.photo, 2); gl.uniform1f(u.real, this.real); gl.uniform4f(u.words, 1 / W, 1 / Hh, innerWidth <= 820 ? 1 : 0, 1);
    gl.bindVertexArray(this.groundV); gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
    u = this.line.u; gl.useProgram(this.line.p); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(this.lineV); gl.depthMask(false);
    gl.uniformMatrix4fv(u.m, false, m); gl.uniform2f(u.screen, W, Hh); gl.uniform1f(u.done, done);
    const thick = W / this.canvas.clientWidth;
    // Faintly through the hills, then properly in front of them.
    for (const [hidden, casing, wide, alpha] of [[true, 0, 4, 0.2], [false, 1, 8.5, 1], [false, 0, 5, 1]]) {
      if (hidden) gl.disable(gl.DEPTH_TEST); else gl.enable(gl.DEPTH_TEST);
      gl.uniform1f(u.casing, casing); gl.uniform1f(u.wide, wide * thick); gl.uniform1f(u.alpha, alpha); gl.drawArrays(gl.TRIANGLES, 0, this.lineCount);
    }
    gl.depthMask(true);
    // Too much for this device: fewer pixels rather than fewer frames.
    if (this.last && began - this.last < 200) { this.slow = began - this.last > 30 ? this.slow + 1 : Math.max(this.slow - 1, 0); if (this.slow > 14 && this.sharpness > 0.8) { this.sharpness *= 0.8; this.slow = 0; } }
    this.last = began;
  }

  /** Whether anything stands between you and a place. */
  sees(p) {
    const e = this.eye;
    for (let i = 1; i < 60; i++) {
      const f = i / 60, x = Math.round((mix(e[0], p[0], f) / this.kmX + 0.5) * (this.w - 1)), y = Math.round((mix(e[2], p[2], f) / this.kmZ + 0.5) * (this.h - 1));
      if (x >= 0 && y >= 0 && x < this.w && y < this.h && this.H[y * this.w + x] * LIFT / 1000 > mix(e[1], p[1], f) + 0.02) return false;
    }
    return true;
  }

  /** Where a place is on the page, or nothing if it's behind you. */
  project(p) {
    const m = this.matrix, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    if (w < 0.05) return null;
    return [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * 0.5 + 0.5) * this.canvas.clientWidth, (0.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * 0.5) * this.canvas.clientHeight, w];
  }
}
