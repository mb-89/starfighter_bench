// shot.ts — a screenshot with its frame written on it. Copied to the clipboard
// (paste it into the chat), and on claude.ai also uploaded to the artifact's
// assets with a db doc, so Claude can open it by name without a paste.

import { assets, put, onClaude } from "./host.ts";

export interface ShotMeta {
  scene: string; frame: number; phase: string; tick: number;
  variants: Record<string, string>; note: string;
}

const MAX_W = 1600;

export function takeShot(src: HTMLCanvasElement, m: ShotMeta, status: (s: string) => void) {
  const k = Math.min(1, MAX_W / src.width);
  const W = Math.round(src.width * k), H = Math.round(src.height * k);
  const strip = 34;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H + strip;
  const g = c.getContext("2d")!;
  g.drawImage(src, 0, 0, W, H);
  g.fillStyle = "#0b0d10";
  g.fillRect(0, H, W, strip);
  g.fillStyle = "#e8edf2";
  g.font = "600 16px system-ui, sans-serif";
  const vs = Object.entries(m.variants).map(([a, b]) => `${a}=${b}`).join("  ");
  const head = `${m.scene} ${String(m.frame).padStart(3, "0")}  ·  ${m.phase}  ·  tick ${m.tick}  ·  ${vs}`;
  g.fillText(m.note ? `${head}  ·  “${m.note}”` : head, 12, H + 23, W - 24);

  const blobP = new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("no image"))), "image/png"));
  const done: string[] = [];
  const say = () => status(done.join(" · "));

  // clipboard: must start inside the key/click handler, so pass the promise
  try {
    const item = new ClipboardItem({ "image/png": blobP });
    navigator.clipboard.write([item]).then(
      () => { done.push("copied, paste it in the chat"); say(); },
      () => { done.push("clipboard refused"); say(); },
    );
  } catch {
    done.push("no image clipboard here");
    say();
  }

  const id = `${m.scene}-${String(m.frame).padStart(3, "0")}-${Date.now().toString(36)}`;
  blobP.then(async (blob) => {
    const a = await assets();
    if (!a) {
      if (!onClaude) {
        // local: save the file instead
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `${id}.png`;
        link.click();
        done.push("downloaded");
        say();
      }
      return;
    }
    const up = await a.upload(blob);
    await put(`shots/${id}`, { ...m, id, assetId: up.id, url: up.url, at: Date.now() });
    done.push(`saved as ${id}`);
    say();
  }).catch((e) => { done.push("save failed: " + (e?.message ?? e)); say(); });
}
