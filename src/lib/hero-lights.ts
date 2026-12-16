const vertex = `#version 300 es
out vec2 uv;
void main() {
  // One oversized triangle covers the canvas without a vertex buffer.
  uv = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 pixel;
uniform float time;
uniform float aspect;

float hash(vec2 cell) {
  return fract(sin(dot(cell, vec2(72.3, 31.7))) * 4312.7);
}

vec3 spectrum(float phase) {
  return 0.52 + 0.48 * cos(phase + vec3(0.0, -2.094, 2.094));
}

float shafts(float axis) {
  float light = 0.0;
  for (int i = 0; i < 10; i++) {
    float n = float(i);
    float seed = hash(vec2(n, 3.0));
    float center = 0.115*n - 0.035 + 0.065*seed + 0.023*sin(0.21*time + n);
    float d = (axis - center) / (0.009 + 0.039*seed);
    float fade = smoothstep(-0.55, 0.88, cos(time*(0.22 + 0.11*seed) + n*2.4));
    light += fade * (exp(-d*d) + 0.24*exp(-0.16*d*d));
  }
  return light;
}

float reflections(float layer) {
  // Keep the reflections compact when the next-show panel stacks below the copy.
  float scale = sqrt(aspect / 2.2);
  vec2 grid = uv * vec2(26.0 * scale, 16.0 / scale);
  grid.x += -0.36*grid.y + 0.91*sin(grid.y*0.25 + time*0.31 + layer);
  grid += vec2(-time*(0.55 + layer*0.22), sin(time*0.32 + layer)*1.7) + layer*7.0;
  vec2 cell = floor(grid);
  vec2 d = (fract(grid) - 0.5) * vec2(1.0, 1.6);
  float seed = hash(cell);
  float pulse = 0.5 + 0.5*cos(time*0.74 + seed*25.0 + cell.x);
  return exp(-dot(d,d)*(12.0 + 10.0*layer)) * smoothstep(0.76, 0.99, seed) * pulse*pulse;
}

void main() {
  vec2 q = uv - vec2(0.74 + 0.15*sin(time*0.14), 1.45);
  float axis = uv.x - 0.055*uv.y - 0.085*sin(time*0.14);
  float haze = 0.6 + 0.22*sin(7.0*q.x + 3.0*q.y + time*0.41) + 0.18*sin(8.0*q.y - time*0.28);
  float phase = time * 0.075;
  vec3 hue = spectrum(phase + 4.8 + 2.6*(axis - 0.68) + haze);
  vec3 color = vec3(0.085, 0.08, 0.145);
  color += (0.08 + 0.21*haze + 0.17*shafts(axis)) * hue * exp(-dot(q,q)*0.74);
  color += spectrum(phase - 0.62) * 0.24 * exp(-6.0*distance(uv, vec2(0.08, 0.95)));
  color += 0.45 * (reflections(0.0) + reflections(1.0)) * (0.095 + 0.21*hue) * (0.4 + 0.6*uv.x);

  // Limit bright overlaps for the muted copy without clipping individual hues.
  float brightness = length(color * sqrt(vec3(0.2126, 0.7152, 0.0722)));
  pixel = vec4(color * min(1.0, 0.26 / brightness), 1.0);
}`;

function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    depth: false,
    powerPreference: "low-power",
  });
  if (!gl) {
    console.warn("WebGL 2 unavailable; using the static hero.");
    return null;
  }

  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      gl.deleteProgram(program);
      throw new Error("Could not allocate hero shader");
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error("Hero shader failed to link", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const time = gl.getUniformLocation(program, "time");
  const aspect = gl.getUniformLocation(program, "aspect");
  gl.uniform1f(aspect, canvas.width / canvas.height);
  new ResizeObserver(([{ contentRect }]) => {
    if (!contentRect.height || gl.isContextLost()) return;
    gl.uniform1f(aspect, contentRect.width / contentRect.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }).observe(canvas);
  return (seconds: number) => {
    gl.uniform1f(time, seconds);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

export function initHeroLights(
  canvas: HTMLCanvasElement,
  toggle: HTMLButtonElement,
) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let draw: ReturnType<typeof createRenderer> | undefined;
  let visible = false;
  let paused = false;
  let seconds = 0;
  let last = 0;
  let frame = 0;

  function animate(now: number) {
    const delta = now - last;
    if (delta >= 1000 / 30) {
      seconds += Math.min(delta, 100) / 1000;
      last = now;
      draw?.(seconds);
    }
    frame = requestAnimationFrame(animate);
  }

  function sync() {
    cancelAnimationFrame(frame);
    if (!reduced.matches && visible && draw === undefined) {
      draw = createRenderer(canvas);
    }
    canvas.hidden = toggle.hidden = reduced.matches || !draw;
    if (!draw || reduced.matches || !visible || document.hidden) return;
    draw(seconds);
    if (!paused) {
      last = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }

  toggle.addEventListener("click", () => {
    paused = !paused;
    toggle.ariaLabel = paused ? "Resume lights" : "Pause lights";
    toggle.title = toggle.ariaLabel;
    toggle.toggleAttribute("data-paused", paused);
    sync();
  });
  canvas.addEventListener("webglcontextlost", () => {
    draw = null;
    sync();
  });
  reduced.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(canvas.closest(".marquee-hero") ?? canvas);
}
