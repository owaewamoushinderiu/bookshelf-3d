import { getContrastInk, hashString, shadeHex } from './format';

export interface BookTextureInput {
  title: string;
  author: string;
  accentColor: string;
  publisher?: string | null;
  publishedYear?: number | null;
  isbn?: string | null;
  seedKey?: string;
}

/** Base design size of the cover canvas (all cover drawing uses these units). */
const COVER_DESIGN_WIDTH = 360;
const COVER_DESIGN_HEIGHT = 540;

/** Default spine canvas size used for stored spine Blobs. */
const SPINE_DEFAULT_WIDTH = 128;
const SPINE_DEFAULT_HEIGHT = 560;

let fontsPromise: Promise<void> | null = null;

/**
 * Makes sure web fonts used on Canvas are loaded before drawing text.
 * Resolves after a short timeout even if fonts are unavailable (offline).
 */
export function ensureCanvasFonts(): Promise<void> {
  if (!fontsPromise) {
    fontsPromise = (async () => {
      if (typeof document === 'undefined' || !('fonts' in document)) return;
      try {
        await Promise.race([
          Promise.all([
            document.fonts.load('700 32px "Cormorant Garamond"'),
            document.fonts.load('600 16px "Inter"'),
          ]),
          new Promise((resolve) => setTimeout(resolve, 2500)),
        ]);
      } catch {
        // Fall back to system fonts silently
      }
    })();
  }
  return fontsPromise;
}

function createSeededRandom(seed: number): () => number {
  let state = seed || 123456789;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function drawClothGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  seed: number,
  isLight: boolean,
): void {
  const rand = createSeededRandom(seed);

  // Subtle horizontal/vertical linen weave
  ctx.save();
  ctx.fillStyle = isLight ? 'rgba(40, 20, 10, 0.03)' : 'rgba(255, 240, 210, 0.035)';
  for (let y = 0; y < height; y += 3) {
    if (rand() > 0.35) {
      ctx.fillRect(0, y, width, 1);
    }
  }
  ctx.fillStyle = isLight ? 'rgba(40, 20, 10, 0.025)' : 'rgba(0, 0, 0, 0.05)';
  for (let x = 0; x < width; x += 3) {
    if (rand() > 0.45) {
      ctx.fillRect(x, 0, 1, height);
    }
  }
  // Fine paper speckles
  const speckCount = Math.floor((width * height) / 90);
  for (let i = 0; i < speckCount; i += 1) {
    const x = Math.floor(rand() * width);
    const y = Math.floor(rand() * height);
    const light = rand() > 0.5;
    ctx.fillStyle = light
      ? 'rgba(255, 248, 232, 0.045)'
      : 'rgba(0, 0, 0, 0.065)';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }

  const remainingStart = lines.join(' ').split(/\s+/).filter(Boolean).length;
  const tailWords = words.slice(remainingStart);
  let lastLine = tailWords.join(' ');
  if (lastLine.length === 0) lastLine = current;

  if (ctx.measureText(lastLine).width > maxWidth) {
    while (lastLine.length > 1 && ctx.measureText(`${lastLine}…`).width > maxWidth) {
      lastLine = lastLine.slice(0, -1).trimEnd();
    }
    lastLine = `${lastLine}…`;
  }
  lines.push(lastLine);
  return lines.slice(0, maxLines);
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        canvas.toBlob(
          (fallback) => {
            if (fallback) resolve(fallback);
            else reject(new Error('Failed to encode canvas texture'));
          },
          'image/jpeg',
          0.9,
        );
      },
      'image/webp',
      0.88,
    );
  });
}

function getLastName(author: string): string {
  const parts = author.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  return parts[parts.length - 1];
}

function createCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable');
  return { canvas, ctx };
}

/**
 * Draws a typographic art-deco front cover onto a Canvas.
 * `scale` multiplies the 360×540 design resolution (use 2 for crisp 3D textures).
 */
export function drawCoverCanvas(input: BookTextureInput, scale = 1): HTMLCanvasElement {
  const width = COVER_DESIGN_WIDTH;
  const height = COVER_DESIGN_HEIGHT;
  const { canvas, ctx } = createCanvas(width * scale, height * scale);
  ctx.scale(scale, scale);

  const seed = hashString(input.seedKey ?? `${input.title}:${input.author}`);
  const variant = seed % 4;
  const ink = getContrastInk(input.accentColor);

  // Base cover gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, shadeHex(input.accentColor, 0.14));
  grad.addColorStop(0.55, input.accentColor);
  grad.addColorStop(1, shadeHex(input.accentColor, -0.32));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  drawClothGrain(ctx, width, height, seed, ink.isLight);

  // Subtle left binding groove
  const hinge = ctx.createLinearGradient(0, 0, 26, 0);
  hinge.addColorStop(0, 'rgba(0,0,0,0.42)');
  hinge.addColorStop(0.42, 'rgba(0,0,0,0.12)');
  hinge.addColorStop(0.65, 'rgba(255,255,255,0.08)');
  hinge.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hinge;
  ctx.fillRect(0, 0, 26, height);

  // Ornamental art-deco geometry by variant
  ctx.save();
  ctx.strokeStyle = ink.accent;
  ctx.fillStyle = ink.accent;

  if (variant === 0) {
    // Classic double gilt frame with corner diamonds
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, width - 48, height - 48);
    ctx.lineWidth = 1;
    ctx.strokeRect(32, 32, width - 64, height - 64);

    // Bottom geometric medallion
    ctx.beginPath();
    ctx.moveTo(width / 2, height - 118);
    ctx.lineTo(width / 2 + 28, height - 90);
    ctx.lineTo(width / 2, height - 62);
    ctx.lineTo(width / 2 - 28, height - 90);
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 0.3;
    ctx.fill();
  } else if (variant === 1) {
    // Art-deco arch portal
    ctx.globalAlpha = 0.16;
    ctx.fillRect(0, height * 0.62, width, height * 0.38);

    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(36, height - 36);
    ctx.lineTo(36, 150);
    ctx.arc(width / 2, 150, width / 2 - 36, Math.PI, 0, false);
    ctx.lineTo(width - 36, height - 36);
    ctx.closePath();
    ctx.stroke();

    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(width / 2, 150, width / 2 - 48, Math.PI, 0, false);
    ctx.stroke();

    // Sunburst lines
    ctx.beginPath();
    for (let i = -3; i <= 3; i += 1) {
      ctx.moveTo(width / 2, height - 80);
      ctx.lineTo(width / 2 + i * 26, height - 132);
    }
    ctx.stroke();
  } else if (variant === 2) {
    // Modernist editorial band with emblem
    ctx.globalAlpha = ink.isLight ? 0.12 : 0.24;
    ctx.fillStyle = ink.isLight ? '#231614' : '#0f0708';
    ctx.fillRect(0, 140, width, 240);

    ctx.globalAlpha = 0.85;
    ctx.fillStyle = ink.accent;
    ctx.fillRect(28, 140, width - 56, 3);
    ctx.fillRect(28, 377, width - 56, 3);

    // Concentric circles emblem
    ctx.strokeStyle = ink.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(width / 2, 446, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(width / 2, 446, 12, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Diamond lattice corner motif
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(26, 26, width - 52, height - 52);

    ctx.beginPath();
    ctx.moveTo(width / 2 - 46, 276);
    ctx.lineTo(width / 2 + 46, 276);
    ctx.stroke();

    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(width / 2, 268);
    ctx.lineTo(width / 2 + 8, 276);
    ctx.lineTo(width / 2, 284);
    ctx.lineTo(width / 2 - 8, 276);
    ctx.closePath();
    ctx.fill();

    // Subtle concentric arcs at the bottom
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.arc(width / 2, height - 26, 70, Math.PI, 0, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(width / 2, height - 26, 92, Math.PI, 0, false);
    ctx.stroke();
  }
  ctx.restore();

  // Author label (top)
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ink.secondary;
  ctx.font = '600 16px "Inter", "Segoe UI", sans-serif';
  const authorUpper = input.author.toLocaleUpperCase('ru-RU');
  const authorY = variant === 1 ? 112 : 84;
  const authorLines = wrapTextLines(ctx, authorUpper, width - 110, 2);
  authorLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, authorY + idx * 22);
  });

  // Title (center)
  ctx.fillStyle = ink.primary;
  const titleLen = input.title.length;
  const fontSize = titleLen > 24 ? 30 : titleLen > 16 ? 35 : 42;
  ctx.font = `700 ${fontSize}px "Cormorant Garamond", Georgia, serif`;
  const titleLines = wrapTextLines(ctx, input.title, width - 92, 4);
  const lineHeight = Math.round(fontSize * 1.12);
  const titleCenterY = variant === 2 ? 256 : variant === 3 ? 198 : 238;
  const startY = titleCenterY - ((titleLines.length - 1) * lineHeight) / 2;

  titleLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, startY + idx * lineHeight);
  });

  // Year / publisher stamp (bottom)
  const footerParts: string[] = [];
  if (input.publisher) footerParts.push(input.publisher.toLocaleUpperCase('ru-RU'));
  if (input.publishedYear) footerParts.push(String(input.publishedYear));
  if (footerParts.length > 0) {
    ctx.fillStyle = ink.accent;
    ctx.globalAlpha = 0.9;
    ctx.font = '600 12px "Inter", "Segoe UI", sans-serif';
    ctx.fillText(footerParts.join(' · '), width / 2, height - 48);
  }
  ctx.restore();

  return canvas;
}

/**
 * Draws a vertical book spine onto a Canvas of arbitrary size.
 * Text runs bottom-to-top (classic Russian/European orientation).
 * Layout is proportional, so thin and thick spines both stay legible.
 */
export function drawSpineCanvas(
  input: BookTextureInput,
  width = SPINE_DEFAULT_WIDTH,
  height = SPINE_DEFAULT_HEIGHT,
): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(width, height);
  const W = canvas.width;
  const H = canvas.height;

  const seed = hashString(input.seedKey ?? `${input.title}:${input.author}`);
  const ink = getContrastInk(input.accentColor);

  // Rounded cylindrical spine shading
  const cyl = ctx.createLinearGradient(0, 0, W, 0);
  cyl.addColorStop(0, shadeHex(input.accentColor, -0.45));
  cyl.addColorStop(0.18, shadeHex(input.accentColor, -0.08));
  cyl.addColorStop(0.42, shadeHex(input.accentColor, 0.16));
  cyl.addColorStop(0.75, input.accentColor);
  cyl.addColorStop(1, shadeHex(input.accentColor, -0.42));
  ctx.fillStyle = cyl;
  ctx.fillRect(0, 0, W, H);

  drawClothGrain(ctx, W, H, seed + 17, ink.isLight);

  // Decorative gilt bands top & bottom
  ctx.save();
  ctx.fillStyle = ink.accent;
  ctx.globalAlpha = 0.78;
  const marginX = Math.max(3, W * 0.078);
  const thickBand = Math.max(2, H * 0.0072);
  const thinBand = Math.max(1, H * 0.0036);
  ctx.fillRect(marginX, H * 0.061, W - marginX * 2, thickBand);
  ctx.fillRect(marginX, H * 0.082, W - marginX * 2, thinBand);
  ctx.fillRect(marginX, H - H * 0.086, W - marginX * 2, thinBand);
  ctx.fillRect(marginX, H - H * 0.064, W - marginX * 2, thickBand);

  // Small publisher diamond at bottom
  const diamond = Math.max(4, W * 0.078);
  const diamondY = H - H * 0.125;
  ctx.beginPath();
  ctx.moveTo(W / 2, diamondY - diamond);
  ctx.lineTo(W / 2 + diamond, diamondY);
  ctx.lineTo(W / 2, diamondY + diamond);
  ctx.lineTo(W / 2 - diamond, diamondY);
  ctx.closePath();
  ctx.fill();

  if (input.publishedYear) {
    ctx.fillStyle = ink.secondary;
    ctx.globalAlpha = 0.85;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.max(8, Math.round(W * 0.14))}px "Inter", "Segoe UI", sans-serif`;
    ctx.fillText(String(input.publishedYear), W / 2, H - H * 0.19);
  }
  ctx.restore();

  // Vertical title (bottom-to-top)
  ctx.save();
  ctx.translate(W / 2, H / 2 - H * 0.032);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const usableLength = H * 0.625;
  let titleText = input.title.trim();
  const baseRatio = titleText.length > 22 ? 0.195 : titleText.length > 15 ? 0.22 : 0.25;
  let titleFontSize = Math.max(8, Math.round(W * baseRatio));
  const minFontSize = Math.max(8, Math.round(W * 0.15));
  ctx.font = `700 ${titleFontSize}px "Cormorant Garamond", Georgia, serif`;
  while (titleFontSize > minFontSize && ctx.measureText(titleText).width > usableLength) {
    titleFontSize -= 1;
    ctx.font = `700 ${titleFontSize}px "Cormorant Garamond", Georgia, serif`;
  }
  while (titleText.length > 3 && ctx.measureText(titleText).width > usableLength) {
    titleText = `${titleText.slice(0, -2).trimEnd()}…`;
  }
  ctx.fillStyle = ink.primary;
  ctx.fillText(titleText, 0, -W * 0.08);

  // Author surname along the spine below title
  const surname = getLastName(input.author).toLocaleUpperCase('ru-RU');
  if (surname) {
    ctx.font = `600 ${Math.max(7, Math.round(W * 0.125))}px "Inter", "Segoe UI", sans-serif`;
    ctx.fillStyle = ink.secondary;
    ctx.fillText(surname, 0, W * 0.17);
  }
  ctx.restore();

  // Top dot mark
  ctx.save();
  ctx.fillStyle = ink.accent;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.arc(W / 2, H * 0.132, Math.max(2, W * 0.04), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return canvas;
}

/**
 * Draws a placeholder back cover (annotation block, publisher, barcode).
 */
export function drawBackCoverCanvas(input: BookTextureInput, scale = 1): HTMLCanvasElement {
  const width = COVER_DESIGN_WIDTH;
  const height = COVER_DESIGN_HEIGHT;
  const { canvas, ctx } = createCanvas(width * scale, height * scale);
  ctx.scale(scale, scale);

  const seed = hashString(`${input.seedKey ?? input.title}:back`);
  const ink = getContrastInk(input.accentColor);

  const grad = ctx.createLinearGradient(width, 0, 0, height);
  grad.addColorStop(0, shadeHex(input.accentColor, 0.08));
  grad.addColorStop(0.6, input.accentColor);
  grad.addColorStop(1, shadeHex(input.accentColor, -0.34));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  drawClothGrain(ctx, width, height, seed, ink.isLight);

  // Binding groove on the right (spine side when viewed from the back)
  const hinge = ctx.createLinearGradient(width, 0, width - 26, 0);
  hinge.addColorStop(0, 'rgba(0,0,0,0.42)');
  hinge.addColorStop(0.45, 'rgba(0,0,0,0.12)');
  hinge.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hinge;
  ctx.fillRect(width - 26, 0, 26, height);

  ctx.save();
  ctx.strokeStyle = ink.accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1;
  ctx.strokeRect(28, 28, width - 56, height - 56);
  ctx.restore();

  // Title and author in a calm editorial block
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ink.primary;
  ctx.font = 'italic 600 26px "Cormorant Garamond", Georgia, serif';
  const titleLines = wrapTextLines(ctx, input.title, width - 100, 2);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, 92 + idx * 30);
  });
  ctx.fillStyle = ink.secondary;
  ctx.font = '600 12px "Inter", "Segoe UI", sans-serif';
  ctx.fillText(
    input.author.toLocaleUpperCase('ru-RU'),
    width / 2,
    92 + titleLines.length * 30 + 6,
  );

  // Ornamental divider
  ctx.fillStyle = ink.accent;
  ctx.globalAlpha = 0.8;
  const dividerY = 92 + titleLines.length * 30 + 34;
  ctx.fillRect(width / 2 - 52, dividerY, 40, 1);
  ctx.fillRect(width / 2 + 12, dividerY, 40, 1);
  ctx.beginPath();
  ctx.moveTo(width / 2, dividerY - 5);
  ctx.lineTo(width / 2 + 5, dividerY);
  ctx.lineTo(width / 2, dividerY + 5);
  ctx.lineTo(width / 2 - 5, dividerY);
  ctx.closePath();
  ctx.fill();

  // Abstract annotation lines (placeholder text block)
  const rand = createSeededRandom(seed + 3);
  ctx.globalAlpha = ink.isLight ? 0.16 : 0.2;
  ctx.fillStyle = ink.primary;
  const blockTop = dividerY + 30;
  for (let i = 0; i < 9; i += 1) {
    const isLast = i === 8;
    const lineWidth = isLast ? 120 + rand() * 60 : 230 + rand() * 30;
    ctx.fillRect((width - 260) / 2, blockTop + i * 17, lineWidth, 5);
  }
  ctx.restore();

  // Barcode block (bottom-right)
  const barcodeW = 128;
  const barcodeH = 72;
  const bx = width - 40 - barcodeW;
  const by = height - 44 - barcodeH;
  ctx.save();
  ctx.fillStyle = '#fbf7ef';
  ctx.fillRect(bx, by, barcodeW, barcodeH);
  ctx.fillStyle = '#16100e';
  const digits = (input.isbn ?? '').replace(/[^0-9X]/gi, '');
  const barRand = createSeededRandom(hashString(digits || input.seedKey || input.title));
  let x = bx + 8;
  while (x < bx + barcodeW - 10) {
    const barWidth = barRand() > 0.62 ? 2 : 1;
    if (barRand() > 0.38) {
      ctx.fillRect(x, by + 7, barWidth, barcodeH - 26);
    }
    x += barWidth + 1;
  }
  ctx.font = '500 9px ui-monospace, "SFMono-Regular", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(digits ? `ISBN ${digits}` : 'BookShelf 3D', bx + barcodeW / 2, by + barcodeH - 10);
  ctx.restore();

  // Publisher / year mark (bottom-left)
  const footerParts: string[] = [];
  if (input.publisher) footerParts.push(input.publisher.toLocaleUpperCase('ru-RU'));
  if (input.publishedYear) footerParts.push(String(input.publishedYear));
  if (footerParts.length > 0) {
    ctx.save();
    ctx.fillStyle = ink.accent;
    ctx.globalAlpha = 0.9;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '600 11px "Inter", "Segoe UI", sans-serif';
    ctx.fillText(footerParts.join(' · '), 44, height - 54);
    ctx.restore();
  }

  return canvas;
}

/**
 * Draws a page-block edge texture with thin cream sheet lines.
 * - `across`: lines run vertically (stacked along the canvas width). Used for the fore-edge.
 * - `along`: lines run horizontally (stacked along the canvas height). Used for top/bottom edges.
 * Thin cover-board bands are drawn at both ends of the stacking axis.
 */
export function drawPageEdgeCanvas(
  orientation: 'across' | 'along',
  accentColor: string,
): HTMLCanvasElement {
  const stack = 512;
  const span = 16;
  const isAcross = orientation === 'across';
  const { canvas, ctx } = createCanvas(isAcross ? stack : span, isAcross ? span : stack);

  // Warm paper base with subtle shading towards the covers
  const base = isAcross
    ? ctx.createLinearGradient(0, 0, stack, 0)
    : ctx.createLinearGradient(0, 0, 0, stack);
  base.addColorStop(0, '#d9ccb2');
  base.addColorStop(0.07, '#efe5d1');
  base.addColorStop(0.5, '#f5ecdb');
  base.addColorStop(0.93, '#efe5d1');
  base.addColorStop(1, '#d9ccb2');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Individual sheet lines
  const rand = createSeededRandom(hashString(`${accentColor}:${orientation}`));
  for (let pos = 0; pos < stack; pos += 2 + Math.floor(rand() * 2)) {
    const alpha = 0.06 + rand() * 0.16;
    ctx.fillStyle = rand() > 0.2
      ? `rgba(128, 102, 70, ${alpha.toFixed(3)})`
      : `rgba(255, 252, 244, ${(alpha + 0.2).toFixed(3)})`;
    if (isAcross) ctx.fillRect(pos, 0, 1, span);
    else ctx.fillRect(0, pos, span, 1);
  }

  // Cover boards at both ends of the block
  const band = Math.round(stack * 0.028);
  ctx.fillStyle = shadeHex(accentColor, -0.18);
  if (isAcross) {
    ctx.fillRect(0, 0, band, span);
    ctx.fillRect(stack - band, 0, band, span);
  } else {
    ctx.fillRect(0, 0, span, band);
    ctx.fillRect(0, stack - band, span, band);
  }

  return canvas;
}

/**
 * Generates a typographic art-deco book cover Blob on Canvas.
 */
export async function generateCoverBlob(input: BookTextureInput): Promise<Blob> {
  await ensureCanvasFonts();
  return canvasToBlob(drawCoverCanvas(input));
}

/**
 * Generates a vertical book spine Blob on Canvas.
 */
export async function generateSpineBlob(input: BookTextureInput): Promise<Blob> {
  await ensureCanvasFonts();
  return canvasToBlob(drawSpineCanvas(input));
}

/**
 * Generates both cover and spine Blobs for a book in parallel.
 */
export async function generateBookTextures(
  input: BookTextureInput,
): Promise<{ coverBlob: Blob; spineBlob: Blob }> {
  const [coverBlob, spineBlob] = await Promise.all([
    generateCoverBlob(input),
    generateSpineBlob(input),
  ]);
  return { coverBlob, spineBlob };
}
