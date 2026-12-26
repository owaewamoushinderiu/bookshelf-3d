export type TextureSide = 'spine' | 'cover' | 'backCover';

export const TEXTURE_SIDE_LABELS: Record<TextureSide, string> = {
  spine: 'Корешок',
  cover: 'Обложка',
  backCover: 'Задняя обложка',
};

export interface Point2D {
  x: number;
  y: number;
}

/** Ordered clockwise starting from top-left: [TL, TR, BR, BL]. */
export type QuadCorners = [Point2D, Point2D, Point2D, Point2D];

export interface ContainedImageRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const MAX_OUTPUT_SIDE = 1024;
const MIN_OUTPUT_SIDE = 32;
const MAX_SOURCE_CROP_SIDE = 2400;
const OUTPUT_QUALITY = 0.85;

/**
 * Computes the rendered image rectangle inside an `object-contain` container.
 */
export function getContainedImageRect(
  containerWidth: number,
  containerHeight: number,
  naturalWidth: number,
  naturalHeight: number,
): ContainedImageRect {
  if (
    containerWidth <= 0 ||
    containerHeight <= 0 ||
    naturalWidth <= 0 ||
    naturalHeight <= 0
  ) {
    return { left: 0, top: 0, width: 0, height: 0 };
  }

  const containerAspect = containerWidth / containerHeight;
  const imageAspect = naturalWidth / naturalHeight;

  if (imageAspect > containerAspect) {
    const width = containerWidth;
    const height = containerWidth / imageAspect;
    return {
      left: 0,
      top: (containerHeight - height) / 2,
      width,
      height,
    };
  }

  const height = containerHeight;
  const width = containerHeight * imageAspect;
  return {
    left: (containerWidth - width) / 2,
    top: 0,
    width,
    height,
  };
}

/**
 * Maps a point in container CSS coordinates into clamped natural image pixels.
 */
export function containerPointToImagePixel(
  point: Point2D,
  imageRect: ContainedImageRect,
  naturalWidth: number,
  naturalHeight: number,
): Point2D {
  if (imageRect.width <= 0 || imageRect.height <= 0) {
    return { x: 0, y: 0 };
  }
  const nx = (point.x - imageRect.left) / imageRect.width;
  const ny = (point.y - imageRect.top) / imageRect.height;
  return {
    x: Math.max(0, Math.min(naturalWidth, nx * naturalWidth)),
    y: Math.max(0, Math.min(naturalHeight, ny * naturalHeight)),
  };
}

/**
 * Maps a natural image pixel coordinate into container CSS coordinates.
 */
export function imagePixelToContainerPoint(
  point: Point2D,
  imageRect: ContainedImageRect,
  naturalWidth: number,
  naturalHeight: number,
): Point2D {
  if (naturalWidth <= 0 || naturalHeight <= 0) {
    return { x: imageRect.left, y: imageRect.top };
  }
  return {
    x: imageRect.left + (point.x / naturalWidth) * imageRect.width,
    y: imageRect.top + (point.y / naturalHeight) * imageRect.height,
  };
}

/**
 * Returns default initial corner positions in natural image pixels
 * matching the expected aspect ratio of the chosen book side.
 */
export function getInitialQuad(
  naturalWidth: number,
  naturalHeight: number,
  side: TextureSide,
): QuadCorners {
  const targetAspect = side === 'spine' ? 0.24 : 2 / 3;
  const maxW = naturalWidth * 0.78;
  const maxH = naturalHeight * 0.8;

  let rectW = maxW;
  let rectH = rectW / targetAspect;
  if (rectH > maxH) {
    rectH = maxH;
    rectW = rectH * targetAspect;
  }

  // Ensure spine selection stays comfortably draggable even on ultra-wide photos
  rectW = Math.max(rectW, naturalWidth * 0.14);
  rectH = Math.max(rectH, naturalHeight * 0.25);

  const cx = naturalWidth / 2;
  const cy = naturalHeight / 2;
  const left = Math.max(0, cx - rectW / 2);
  const right = Math.min(naturalWidth, cx + rectW / 2);
  const top = Math.max(0, cy - rectH / 2);
  const bottom = Math.min(naturalHeight, cy + rectH / 2);

  return [
    { x: left, y: top }, // TL
    { x: right, y: top }, // TR
    { x: right, y: bottom }, // BR
    { x: left, y: bottom }, // BL
  ];
}

/**
 * Checks whether the 4 corners form a non-degenerate convex quadrilateral
 * in clockwise screen order (positive Y down).
 */
export function isValidConvexQuad(corners: QuadCorners): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i += 1) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const c = corners[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-3) return false;
    const currentSign = cross > 0 ? 1 : -1;
    if (sign === 0) sign = currentSign;
    else if (sign !== currentSign) return false;
  }
  return true;
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Computes destination rectangle dimensions capped at `MAX_OUTPUT_SIDE` (1024px)
 * while preserving the aspect ratio derived from opposite edge averages.
 */
export function computeOutputDimensions(corners: QuadCorners): {
  outW: number;
  outH: number;
} {
  const [tl, tr, br, bl] = corners;
  const rawW = Math.round((dist(tl, tr) + dist(bl, br)) / 2);
  const rawH = Math.round((dist(tl, bl) + dist(tr, br)) / 2);

  let outW = Math.max(MIN_OUTPUT_SIDE, rawW);
  let outH = Math.max(MIN_OUTPUT_SIDE, rawH);

  const longest = Math.max(outW, outH);
  if (longest > MAX_OUTPUT_SIDE) {
    const scale = MAX_OUTPUT_SIDE / longest;
    outW = Math.max(MIN_OUTPUT_SIDE, Math.round(outW * scale));
    outH = Math.max(MIN_OUTPUT_SIDE, Math.round(outH * scale));
  }

  return { outW, outH };
}

/**
 * Solves an 8x8 linear system A * x = b using Gaussian elimination with partial pivoting.
 */
function solveLinearSystem8x8(matrix: number[][], rhs: number[]): number[] {
  const n = 8;
  const aug = matrix.map((row, i) => [...row, rhs[i]]);

  for (let col = 0; col < n; col += 1) {
    let pivotRow = col;
    let maxAbs = Math.abs(aug[col][col]);
    for (let row = col + 1; row < n; row += 1) {
      const value = Math.abs(aug[row][col]);
      if (value > maxAbs) {
        maxAbs = value;
        pivotRow = row;
      }
    }

    if (maxAbs < 1e-10) {
      throw new Error('Singular homography matrix: corners cannot be collinear.');
    }

    if (pivotRow !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivotRow];
      aug[pivotRow] = tmp;
    }

    const pivot = aug[col][col];
    for (let j = col; j <= n; j += 1) {
      aug[col][j] /= pivot;
    }

    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const factor = aug[row][col];
      if (factor === 0) continue;
      for (let j = col; j <= n; j += 1) {
        aug[row][j] -= factor * aug[col][j];
      }
    }
  }

  return aug.map((row) => row[n]);
}

/**
 * Computes the 3x3 inverse projective homography matrix mapping
 * destination rectangle coordinates (u, v) into source image pixels (x, y).
 * Returned as a 9-element row-major tuple with h[8] = 1.
 */
export function computeInverseHomography(
  outW: number,
  outH: number,
  srcCorners: QuadCorners,
): readonly [number, number, number, number, number, number, number, number, number] {
  const dstCorners: QuadCorners = [
    { x: 0, y: 0 },
    { x: outW, y: 0 },
    { x: outW, y: outH },
    { x: 0, y: outH },
  ];

  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i += 1) {
    const u = dstCorners[i].x;
    const v = dstCorners[i].y;
    const x = srcCorners[i].x;
    const y = srcCorners[i].y;

    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);

    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }

  const h = solveLinearSystem8x8(A, b);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

function encodeCanvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (webpBlob) => {
        if (webpBlob && webpBlob.type === 'image/webp') {
          resolve(webpBlob);
          return;
        }
        canvas.toBlob(
          (jpegBlob) => {
            if (jpegBlob) resolve(jpegBlob);
            else if (webpBlob) resolve(webpBlob);
            else reject(new Error('Failed to encode warped texture'));
          },
          'image/jpeg',
          OUTPUT_QUALITY,
        );
      },
      'image/webp',
      OUTPUT_QUALITY,
    );
  });
}

/**
 * Rectifies the quadrilateral region `[TL, TR, BR, BL]` (in natural image pixels)
 * into a flat rectangular WebP/JPEG Blob using inverse homography and
 * bilinear pixel interpolation.
 */
export async function warpPerspectiveToBlob(
  sourceImage: HTMLImageElement,
  corners: QuadCorners,
): Promise<Blob> {
  if (!isValidConvexQuad(corners)) {
    throw new Error('Углы должны образовывать выпуклый четырёхугольник без самопересечений.');
  }

  const naturalW = sourceImage.naturalWidth;
  const naturalH = sourceImage.naturalHeight;
  if (naturalW <= 0 || naturalH <= 0) {
    throw new Error('Исходное изображение не загружено.');
  }

  const { outW, outH } = computeOutputDimensions(corners);

  // Crop only the bounding box of the selected corners to keep mobile RAM low
  // while preserving full source resolution on tight selections (e.g., thin spines).
  const margin = 2;
  const minX = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.x))) - margin);
  const minY = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.y))) - margin);
  const maxX = Math.min(naturalW, Math.ceil(Math.max(...corners.map((p) => p.x))) + margin);
  const maxY = Math.min(naturalH, Math.ceil(Math.max(...corners.map((p) => p.y))) + margin);

  const cropW = Math.max(2, maxX - minX);
  const cropH = Math.max(2, maxY - minY);
  const cropScale =
    Math.max(cropW, cropH) > MAX_SOURCE_CROP_SIDE
      ? MAX_SOURCE_CROP_SIDE / Math.max(cropW, cropH)
      : 1;

  const srcW = Math.max(2, Math.round(cropW * cropScale));
  const srcH = Math.max(2, Math.round(cropH * cropScale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) throw new Error('Canvas 2D context is unavailable.');

  srcCtx.drawImage(sourceImage, minX, minY, cropW, cropH, 0, 0, srcW, srcH);
  const srcImageData = srcCtx.getImageData(0, 0, srcW, srcH);
  const srcPixels = srcImageData.data;

  const localCorners: QuadCorners = [
    { x: (corners[0].x - minX) * cropScale, y: (corners[0].y - minY) * cropScale },
    { x: (corners[1].x - minX) * cropScale, y: (corners[1].y - minY) * cropScale },
    { x: (corners[2].x - minX) * cropScale, y: (corners[2].y - minY) * cropScale },
    { x: (corners[3].x - minX) * cropScale, y: (corners[3].y - minY) * cropScale },
  ];

  const [h0, h1, h2, h3, h4, h5, h6, h7] = computeInverseHomography(
    outW,
    outH,
    localCorners,
  );

  const dstCanvas = document.createElement('canvas');
  dstCanvas.width = outW;
  dstCanvas.height = outH;
  const dstCtx = dstCanvas.getContext('2d');
  if (!dstCtx) throw new Error('Output Canvas 2D context is unavailable.');

  const dstImageData = dstCtx.createImageData(outW, outH);
  const dstPixels = dstImageData.data;

  const maxSrcX = srcW - 1;
  const maxSrcY = srcH - 1;

  for (let dy = 0; dy < outH; dy += 1) {
    const v = dy + 0.5;
    const rowBaseX = h1 * v + h2;
    const rowBaseY = h4 * v + h5;
    const rowBaseW = h7 * v + 1;
    let dstIdx = dy * outW * 4;

    for (let dx = 0; dx < outW; dx += 1) {
      const u = dx + 0.5;
      const w = h6 * u + rowBaseW;
      const invW = 1 / w;

      let sx = (h0 * u + rowBaseX) * invW - 0.5;
      let sy = (h3 * u + rowBaseY) * invW - 0.5;

      if (sx < 0) sx = 0;
      else if (sx > maxSrcX) sx = maxSrcX;
      if (sy < 0) sy = 0;
      else if (sy > maxSrcY) sy = maxSrcY;

      const x0 = sx | 0;
      const y0 = sy | 0;
      const x1 = x0 < maxSrcX ? x0 + 1 : maxSrcX;
      const y1 = y0 < maxSrcY ? y0 + 1 : maxSrcY;

      const fx = sx - x0;
      const fy = sy - y0;
      const invFx = 1 - fx;
      const invFy = 1 - fy;

      const w00 = invFx * invFy;
      const w10 = fx * invFy;
      const w01 = invFx * fy;
      const w11 = fx * fy;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      dstPixels[dstIdx] = Math.round(
        srcPixels[i00] * w00 +
          srcPixels[i10] * w10 +
          srcPixels[i01] * w01 +
          srcPixels[i11] * w11,
      );
      dstPixels[dstIdx + 1] = Math.round(
        srcPixels[i00 + 1] * w00 +
          srcPixels[i10 + 1] * w10 +
          srcPixels[i01 + 1] * w01 +
          srcPixels[i11 + 1] * w11,
      );
      dstPixels[dstIdx + 2] = Math.round(
        srcPixels[i00 + 2] * w00 +
          srcPixels[i10 + 2] * w10 +
          srcPixels[i01 + 2] * w01 +
          srcPixels[i11 + 2] * w11,
      );
      dstPixels[dstIdx + 3] = 255;

      dstIdx += 4;
    }
  }

  dstCtx.putImageData(dstImageData, 0, 0);

  // Release temporary source canvas backing store promptly
  srcCanvas.width = 0;
  srcCanvas.height = 0;

  try {
    return await encodeCanvasBlob(dstCanvas);
  } finally {
    dstCanvas.width = 0;
    dstCanvas.height = 0;
  }
}
