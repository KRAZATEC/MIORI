export type MediaPart = {
  name: string;
  text: string;
  image?: string;
  pdf?: File;
  page?: number;
  pages?: number;
  visual?: boolean;
  shortened?: boolean;
};
function jpeg(canvas: HTMLCanvasElement) {
  for (const q of [0.89, 0.74, 0.56]) {
    const data = canvas.toDataURL("image/jpeg", q).split(",")[1];
    if (data.length <= 1450000) return data;
  }
  throw Error("This image is too detailed. Choose a smaller one.");
}
function surface(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext("2d", { alpha: false })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}
export async function readMedia(
  file: File,
  page = 1,
  visual = false,
): Promise<MediaPart> {
  const name = file.name.slice(0, 126);
  if (file.size === 0 || file.size > 12 * 1024 * 1024)
    throw Error("Use a nonempty image or PDF up to 12 MB.");
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const sig = String.fromCharCode(...head);
  if (/\.pdf$/i.test(file.name)) {
    if (!sig.startsWith("%PDF-")) throw Error("This file has no PDF header.");
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).href;
    const load = pdf.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      maxImageSize: 16000000,
      disableFontFace: true,
      useSystemFonts: true,
      stopAtErrors: true,
    });
    const timeout = setTimeout(() => void load.destroy(), 25000);
    try {
      const doc = await load.promise;
      if (page > doc.numPages || page < 1) throw Error("Page unavailable");
      const selected = await doc.getPage(page);
      const base = selected.getViewport({ scale: 1 });
      const viewport = selected.getViewport({
        scale: Math.min(3, 1440 / Math.max(base.width, base.height)),
      });
      const { canvas } = surface(viewport.width, viewport.height);
      await selected.render({
        canvas,
        viewport,
        annotationMode: pdf.AnnotationMode.DISABLE,
      }).promise;
      const content = await selected.getTextContent();
      const all = content.items
        .map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : " ") : ""))
        .join("")
        .trim();
      let text = all.slice(0, 6000);
      while (new TextEncoder().encode(text).length > 6000)
        text = text.slice(0, Math.floor(text.length * 0.9));
      return {
        name,
        text,
        image: jpeg(canvas),
        page,
        pages: doc.numPages,
        pdf: file,
        visual: visual || !text,
        shortened: text.length < all.length,
      };
    } catch (e) {
      throw Error(
        (e as Error).name === "PasswordException"
          ? "Unlock the PDF before attaching it."
          : "Could not read that PDF page. Try an unlocked, smaller PDF.",
      );
    } finally {
      clearTimeout(timeout);
      await load.destroy();
    }
  }
  if (!(
    sig.startsWith("\x89PNG\r\n\x1a\n") ||
    (head[0] === 255 && head[1] === 216 && head[2] === 255) ||
    (sig.startsWith("RIFF") && sig.endsWith("WEBP"))
  ))
    throw Error("Choose a valid PNG, JPEG or WebP image.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error("This image could not be decoded.");
  });
  try {
    const { width, height } = bitmap;
    if (width * height > 40000000)
      throw Error("Choose an image below 40 megapixels.");
    const scale = Math.min(1, 1440 / Math.max(width, height));
    const { canvas, ctx } = surface(width * scale, height * scale);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return { name, text: "", image: jpeg(canvas), visual: true };
  } finally {
    bitmap.close();
  }
}
