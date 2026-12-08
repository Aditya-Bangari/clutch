"use client";

import { useEffect, useRef } from "react";
import { SILK_FRAGMENT } from "./silk-shader.glsl";

type RGB = [number, number, number];

/** Palettes per game: dark → mid → highlight → mid → dark (5 stops, like the original). */
export const SILK_PALETTES = {
  // CS2: deep navy silk with orange and steel-blue sheen
  cs2: [
    [0.027, 0.035, 0.06],
    [0.05, 0.1, 0.2],
    [0.62, 0.36, 0.1],
    [0.05, 0.1, 0.2],
    [0.027, 0.035, 0.06],
  ],
  // The original "Calm Violet"
  violet: [
    [0.078, 0.043, 0.18],
    [0.235, 0.008, 0.643],
    [0.427, 0.29, 1.0],
    [0.235, 0.008, 0.643],
    [0.078, 0.043, 0.18],
  ],
} satisfies Record<string, RGB[]>;

const VERTEX = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

/**
 * Full-bleed animated silk (WebGL1, no dependencies). Built to be cheap:
 * capped resolution, pauses off-screen and in hidden tabs, a single still
 * frame for reduced motion, and renders nothing if WebGL is unavailable.
 */
export function SilkBackground({
  palette = SILK_PALETTES.cs2,
  className,
}: {
  palette?: RGB[];
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!canvas || !gl || gl.isContextLost()) return;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = compile(gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl.FRAGMENT_SHADER, SILK_FRAGMENT);
    if (!vs || !fs) return;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    // One triangle that covers the screen
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const u = (name: string) => gl.getUniformLocation(prog, name);
    const colors = new Float32Array(24);
    palette.forEach((c, i) => colors.set(c, i * 3));
    gl.uniform3fv(u("u_colors"), colors);
    // Recipe values from the original shader
    gl.uniform4f(u("u_shape"), 1.2, 0.4, 0.5, 0.0);
    gl.uniform4f(u("u_surface"), 2.4, 1.0, 0.0, 1.0);
    gl.uniform4f(u("u_finish"), 0.0, 0.35, 0.0, 0.03);
    gl.uniform4f(u("u_transform"), 7.0, 0.0, 0.02, 1.0);
    const uScene = u("u_scene");

    // Soft silk doesn't need retina pixels: cap the backing resolution.
    const resize = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 1) * 0.75;
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    const draw = (seconds: number) => {
      gl.uniform4f(uScene, canvas.width, canvas.height, seconds * 0.33, palette.length);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let visible = true;
    const start = performance.now();
    const loop = (now: number) => {
      draw((now - start) / 1000);
      frame = requestAnimationFrame(loop);
    };
    const update = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      if (reduceMotion.matches) draw(12); // one calm still frame
      else if (visible && !document.hidden) frame = requestAnimationFrame(loop);
    };

    const ro = new ResizeObserver(() => {
      resize();
      if (!frame) draw(12);
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      update();
    });
    io.observe(canvas);
    document.addEventListener("visibilitychange", update);
    reduceMotion.addEventListener("change", update);
    resize();
    update();

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
      reduceMotion.removeEventListener("change", update);
      // Free our GPU objects but keep the context alive: a canvas has exactly
      // one WebGL context, and losing it here would leave the canvas dead
      // (grey) when React mounts the component again (Strict Mode in dev,
      // palette change, fast refresh).
      gl.deleteBuffer(buffer);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [palette]);

  return <canvas ref={ref} aria-hidden className={className} />;
}
