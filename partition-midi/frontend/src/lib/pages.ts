/** Pages importées et retouches, entièrement dans le navigateur. */
import type { PercentCrop } from 'react-image-crop';

export const MAX_PAGES = 10;
const MAX_SIDE = 4000;
const MAX_PIXELS = 12_000_000; // Safari sur iPhone refuse les canvas au-delà de 16 Mpx
const PDF_WIDTH = 2000;

export interface Edits {
  quarterTurns: number; // 0 à 3, sens horaire
  tilt: number; // degrés
  contrast: number; // -50 à 100
  brightness: number; // -50 à 50
  blackAndWhite: boolean;
  crop?: PercentCrop;
}

export interface Page {
  id: string;
  name: string;
  source: HTMLCanvasElement;
  edits: Edits;
}

export const NO_EDITS: Edits = {
  quarterTurns: 0,
  tilt: 0,
  contrast: 0,
  brightness: 0,
  blackAndWhite: false,
};

function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

const newPage = (name: string, source: HTMLCanvasElement): Page => ({
  id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, // absent hors HTTPS
  name,
  source,
  edits: NO_EDITS,
});

/** Lit un fichier JPG, PNG ou PDF ; `room` limite le nombre de pages lues. */
export async function readFile(file: File, room: number): Promise<Page[]> {
  const name = file.name.replace(/\.[^.]+$/, '');
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    return readPdf(file, name, room);
  }
  const bitmap = await createImageBitmap(file); // applique l'orientation EXIF des photos
  const { width, height } = bitmap;
  const scale = Math.min(
    1,
    MAX_SIDE / Math.max(width, height),
    Math.sqrt(MAX_PIXELS / (width * height)),
  );
  const { canvas, context } = createCanvas(width * scale, height * scale);
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return [newPage(name, canvas)];
}

async function readPdf(file: File, name: string, room: number): Promise<Page[]> {
  // Chargé à la demande : la plupart des visiteurs importent une photo.
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  try {
    const pdf = await task.promise;
    const pages: Page[] = [];
    for (let number = 1; number <= Math.min(pdf.numPages, room); number++) {
      const page = await pdf.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(
        PDF_WIDTH / base.width,
        Math.sqrt(MAX_PIXELS / (base.width * base.height)),
      );
      const viewport = page.getViewport({ scale });
      const { canvas } = createCanvas(viewport.width, viewport.height);
      await page.render({ canvas, viewport }).promise;
      pages.push(newPage(pdf.numPages > 1 ? `${name}, page ${number}` : name, canvas));
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

/** Applique rotation, contraste et noir et blanc (pas le recadrage). */
export function render(source: HTMLCanvasElement, edits: Edits, maxSide = Infinity) {
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  const width = source.width * scale;
  const height = source.height * scale;
  const angle = ((edits.quarterTurns * 90 + edits.tilt) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const { canvas, context } = createCanvas(width * cos + height * sin, width * sin + height * cos);
  context.imageSmoothingQuality = 'high';
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(angle);
  context.drawImage(source, -width / 2, -height / 2, width, height);
  if (edits.contrast || edits.brightness || edits.blackAndWhite) adjustTones(context, edits);
  return canvas;
}

/** Calcul direct sur les pixels : `context.filter` n'existe pas dans toutes les versions de Safari. */
function adjustTones(context: CanvasRenderingContext2D, edits: Edits) {
  const { width, height } = context.canvas;
  const image = context.getImageData(0, 0, width, height);
  const { data } = image;
  const gain = edits.contrast >= 0 ? 1 + edits.contrast / 40 : 1 + edits.contrast / 100;
  const table = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) table[i] = (i - 128) * gain + 128 + edits.brightness * 1.5;

  if (!edits.blackAndWhite) {
    for (let i = 0; i < data.length; i++) if (i % 4 !== 3) data[i] = table[data[i]];
  } else {
    // Contraste local (rapport au voisinage) : un seuil unique noircirait les zones d'ombre.
    // Le contraste règle la raideur, la luminosité décale le seuil.
    const gray = new Uint8Array(width * height);
    for (let i = 0; i < gray.length; i++) {
      gray[i] = 0.299 * data[4 * i] + 0.587 * data[4 * i + 1] + 0.114 * data[4 * i + 2];
    }
    const sums = new Float64Array((width + 1) * (height + 1));
    for (let y = 0; y < height; y++) {
      let row = 0;
      for (let x = 0; x < width; x++) {
        row += gray[y * width + x];
        sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1] + row;
      }
    }
    const radius = Math.max(8, Math.round(Math.min(width, height) / 50));
    const dark = 0.4 - edits.brightness / 300;
    const slope = (255 * gain) / 0.5;
    for (let y = 0; y < height; y++) {
      const top = Math.max(0, y - radius);
      const bottom = Math.min(height, y + radius + 1);
      for (let x = 0; x < width; x++) {
        const left = Math.max(0, x - radius);
        const right = Math.min(width, x + radius + 1);
        const sum =
          sums[bottom * (width + 1) + right] -
          sums[top * (width + 1) + right] -
          sums[bottom * (width + 1) + left] +
          sums[top * (width + 1) + left];
        const mean = sum / ((bottom - top) * (right - left));
        const i = y * width + x;
        data[4 * i] = data[4 * i + 1] = data[4 * i + 2] =
          (gray[i] / Math.max(mean, 1) - dark) * slope;
      }
    }
  }
  context.putImageData(image, 0, 0);
}

/**
 * Image finale, en pleine résolution, à envoyer au serveur.
 *
 * Le noir et blanc n'est ici qu'un aperçu : le serveur l'applique lui-même, après avoir redressé la
 * page. Fait avant, il noircirait le bord de la feuille et empêcherait de la détecter.
 */
export async function exportPage(page: Page): Promise<File> {
  let canvas = render(page.source, { ...page.edits, blackAndWhite: false });
  const crop = page.edits.crop;
  if (crop?.width && crop.height) {
    const width = (canvas.width * crop.width) / 100;
    const height = (canvas.height * crop.height) / 100;
    const cropped = createCanvas(width, height);
    const x = (canvas.width * crop.x) / 100;
    const y = (canvas.height * crop.y) / 100;
    cropped.context.drawImage(canvas, -Math.round(x), -Math.round(y));
    canvas = cropped.canvas;
  }
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.95));
  if (!blob) throw new Error('L’image n’a pas pu être préparée. Essayez de la recadrer.');
  return new File([blob], 'page.jpg', { type: 'image/jpeg' });
}
