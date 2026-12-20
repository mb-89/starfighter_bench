// passes.ts — what each part of the frame costs.
//
// GPU time per render pass from timer queries (EXT_disjoint_timer_query_webgl2),
// where the browser offers them; results arrive a frame or two late and are
// averaged. Where it does not, measure() times a few frames with a sync after
// each pass (wall clock: it stalls those frames, so it is a button, not always on).
// CPU time is what our code spends issuing each pass.

export interface PassCost { name: string; gpu: number | null; cpu: number }

export interface PassTimer {
  readonly gpuTimer: boolean;
  begin(name: string): void;
  end(): void;
  frameDone(): void;
  measure(frames?: number): void;
  measuring(): boolean;
  costs(): PassCost[];
}

export function createPassTimer(gl: WebGL2RenderingContext): PassTimer {
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const avg = new Map<string, { gpu: number | null; cpu: number }>();
  const open: { q: WebGLQuery; name: string }[] = [];
  let cur: { name: string; q: WebGLQuery | null; t0: number } | null = null;
  let syncLeft = 0;
  const px = new Uint8Array(4);
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const ease = (old: number | null, v: number) => (old == null ? v : old * 0.9 + v * 0.1);
  const put = (name: string, gpu: number | null, cpu: number | null) => {
    const a = avg.get(name) ?? { gpu: null, cpu: 0 };
    if (gpu != null) a.gpu = ease(a.gpu, gpu);
    if (cpu != null) a.cpu = ease(a.cpu, cpu);
    avg.set(name, a);
  };

  return {
    gpuTimer: !!ext,
    begin(name) {
      if (cur) this.end();
      if (syncLeft > 0) sync();
      let q: WebGLQuery | null = null;
      if (ext && syncLeft === 0) {
        q = gl.createQuery();
        if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      }
      cur = { name, q, t0: performance.now() };
    },
    end() {
      if (!cur) return;
      const cpu = performance.now() - cur.t0;
      if (cur.q && ext) { gl.endQuery(ext.TIME_ELAPSED_EXT); open.push({ q: cur.q, name: cur.name }); }
      if (syncLeft > 0) { sync(); put(cur.name, performance.now() - cur.t0, cpu); }
      else put(cur.name, null, cpu);
      cur = null;
    },
    frameDone() {
      if (cur) this.end();
      if (syncLeft > 0) syncLeft--;
      if (!ext) return;
      const lost = gl.getParameter(ext.GPU_DISJOINT_EXT);
      while (open.length) {
        const { q, name } = open[0];
        if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
        const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) as number;
        gl.deleteQuery(q);
        open.shift();
        if (!lost) put(name, ns / 1e6, null);
      }
    },
    measure(frames = 60) { avg.clear(); syncLeft = frames; },
    measuring: () => syncLeft > 0,
    costs: () => [...avg].map(([name, a]) => ({ name, ...a })),
  };
}
