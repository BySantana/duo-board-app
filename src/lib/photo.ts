/**
 * Prepara a foto de perfil antes do envio: a API não redimensiona e aceita até 1 MB
 * (API.md › PUT /members/me/photo). Recorta um quadrado, reduz para 512×512 e codifica em
 * WebP (JPEG onde o navegador não gera WebP).
 */

export const PHOTO_ACCEPT = ["image/jpeg", "image/png", "image/webp"] as const;
export const PHOTO_MAX_BYTES = 1024 * 1024;
const PHOTO_SIZE = 512;
const QUALITIES = [0.85, 0.7, 0.5];

export class PhotoError extends Error {}

export function isAcceptedPhoto(file: File): boolean {
  return (PHOTO_ACCEPT as readonly string[]).includes(file.type);
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function preparePhoto(file: File): Promise<Blob> {
  if (!isAcceptedPhoto(file)) throw new PhotoError("Use uma foto JPEG, PNG ou WebP.");

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new PhotoError("Não consegui ler essa imagem. Tente outra.");
  }

  const side = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - side) / 2;
  // Em retrato o rosto costuma estar na parte de cima: recorta um pouco acima do centro.
  const sy =
    bitmap.height > bitmap.width ? (bitmap.height - side) * 0.3 : (bitmap.height - side) / 2;
  const out = Math.min(PHOTO_SIZE, side);

  const canvas = document.createElement("canvas");
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new PhotoError("Seu navegador não conseguiu processar a imagem.");
  ctx.fillStyle = "#ffffff"; // fundo para PNG com transparência
  ctx.fillRect(0, 0, out, out);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, out, out);
  bitmap.close();

  for (const quality of QUALITIES) {
    let blob = await toBlob(canvas, "image/webp", quality);
    // Navegador sem encoder WebP devolve PNG: usa JPEG.
    if (blob?.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", quality);
    if (blob && blob.size <= PHOTO_MAX_BYTES) return blob;
  }
  throw new PhotoError("A foto ficou maior que 1 MB. Tente outra imagem.");
}
