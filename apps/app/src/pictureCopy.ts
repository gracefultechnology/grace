// spec/app/files.md, "A picture leaves the tablet only as a smaller copy without its location"
import { copyLongestSide, copyMayLeave } from "../gen/app__files.ts";
import { webView } from "./surfacePlugin.ts";

const qualities = [0.85, 0.7, 0.55, 0.4];

const base64 = (bytes: Uint8Array) => {
  let text = "";
  for (let at = 0; at < bytes.length; at += 32_768) text += String.fromCharCode(...bytes.subarray(at, at + 32_768));
  return webView.window.btoa(text);
};

export async function pictureCopy(data: string, type: string): Promise<{ longest: number; data: string }> {
  const picture = await webView.window.createImageBitmap(new Blob([Uint8Array.from(webView.window.atob(data), (letter) => letter.charCodeAt(0))], { type }));
  const scale = Math.min(1, copyLongestSide / Math.max(picture.width, picture.height));
  const canvas = webView.document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const drawing = canvas.getContext("2d");
  if (drawing === null) throw new Error("This picture can’t be copied");
  drawing.fillStyle = "#fff";
  drawing.fillRect(0, 0, canvas.width, canvas.height);
  drawing.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const longest = Math.max(canvas.width, canvas.height);
  for (const quality of qualities) {
    const copy = await new Promise<Blob | null>((resolve) => { canvas.toBlob(resolve, "image/jpeg", quality); });
    if (copy !== null && copyMayLeave(longest, copy.size)) return { longest, data: base64(new Uint8Array(await copy.arrayBuffer())) };
  }
  throw new Error("This picture is too large to send");
}
