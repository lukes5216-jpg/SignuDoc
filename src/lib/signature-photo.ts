// Turns a photo of a handwritten signature into a clean signature image: the
// ink kept in the pen's colour, the paper made transparent, and the picture
// cropped to the writing.
//
// A photo of paper is rarely evenly lit, so the paper's brightness is
// measured across the picture in blocks and each pixel is compared with the
// paper around it, not with one value for the whole photo. That also keeps a
// shadow or a dark table at the edge of the photo from being taken for ink:
// it is as dark as everything near it. An area that is mostly dark, judged
// over a block and its neighbours, is not writing either (a pen stroke is
// thin), but the edge of the paper or its shadow. It is left out, and so is any dark patch that runs into such a
// block or off the edge of the photo, which is where the rest of that edge
// spills over.
//
// This works on raw RGBA pixels so that it runs the same in the browser and
// in tests.

export type RgbaImage = {
  data: Uint8ClampedArray;
  height: number;
  width: number;
};

export type SignatureInk = {
  data: Uint8ClampedArray<ArrayBuffer>;
  height: number;
  width: number;
  /** Share of the cropped picture that is ink, from 0 to 1. */
  inkShare: number;
};

const BLOCK_SIZE = 24;
// How much darker than the paper around it a pixel must be to start counting
// as ink, and to count fully, as shares of the paper's brightness.
const INK_START = 0.14;
const INK_FULL = 0.38;
// Paper so dark that nothing written on it would show is not looked at.
const MIN_PAPER_LUMINANCE = 60;
const MAX_BLOCK_INK_SHARE = 0.5;
const CROP_PADDING_SHARE = 0.04;

function luminance(r: number, g: number, b: number) {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** The paper's brightness in each block: the bright end of the block. */
function measurePaper(lum: Float32Array, width: number, height: number) {
  const columns = Math.max(1, Math.ceil(width / BLOCK_SIZE));
  const rows = Math.max(1, Math.ceil(height / BLOCK_SIZE));
  const blockPaper = new Float32Array(columns * rows);
  const sample: number[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      sample.length = 0;
      const yEnd = Math.min(height, (row + 1) * BLOCK_SIZE);
      const xEnd = Math.min(width, (column + 1) * BLOCK_SIZE);

      for (let y = row * BLOCK_SIZE; y < yEnd; y += 1) {
        for (let x = column * BLOCK_SIZE; x < xEnd; x += 1) {
          sample.push(lum[y * width + x]);
        }
      }

      sample.sort((left, right) => left - right);
      blockPaper[row * columns + column] =
        sample[Math.floor((sample.length - 1) * 0.9)] ?? 255;
    }
  }

  return { columns, paper: blockPaper, rows };
}

/**
 * The ink in a photo of a signature, cropped to the writing on a transparent
 * background, or null when no writing stands out from the paper.
 */
export function extractSignatureInk(image: RgbaImage): SignatureInk | null {
  const { data, height, width } = image;

  if (width < 2 || height < 2 || data.length < width * height * 4) {
    return null;
  }

  const lum = new Float32Array(width * height);

  for (let i = 0; i < width * height; i += 1) {
    lum[i] = luminance(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  }

  const { columns, paper, rows } = measurePaper(lum, width, height);
  const alpha = new Float32Array(width * height);
  const blockInk = new Uint32Array(columns * rows);
  const blockArea = new Uint32Array(columns * rows);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      const block =
        Math.floor(y / BLOCK_SIZE) * columns + Math.floor(x / BLOCK_SIZE);
      const paperLum = paper[block];

      blockArea[block] += 1;

      if (paperLum < MIN_PAPER_LUMINANCE) {
        continue;
      }

      const darkness = (paperLum - lum[index]) / paperLum;
      const value = Math.min(
        1,
        Math.max(0, (darkness - INK_START) / (INK_FULL - INK_START)),
      );

      alpha[index] = value;

      if (value >= 0.5) {
        blockInk[block] += 1;
      }
    }
  }

  // Leave out mostly-dark areas, and paper too dark to read.
  const darkArea = new Uint8Array(columns * rows);

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      let ink = 0;
      let area = 0;

      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const r = row + dy;
          const c = column + dx;

          if (r >= 0 && r < rows && c >= 0 && c < columns) {
            ink += blockInk[r * columns + c];
            area += blockArea[r * columns + c];
          }
        }
      }

      darkArea[row * columns + column] =
        ink > area * MAX_BLOCK_INK_SHARE ? 1 : 0;
    }
  }

  const excluded = new Uint8Array(width * height);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const block =
        Math.floor(y / BLOCK_SIZE) * columns + Math.floor(x / BLOCK_SIZE);

      if (paper[block] < MIN_PAPER_LUMINANCE || darkArea[block] === 1) {
        excluded[y * width + x] = 1;
        alpha[y * width + x] = 0;
      }
    }
  }

  // Each connected patch of ink is kept or dropped whole: dropped when it
  // touches a left-out block or the edge of the photo.
  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  const patch: number[] = [];

  for (let start = 0; start < width * height; start += 1) {
    if (seen[start] || alpha[start] <= 0) {
      continue;
    }

    let touchesEdge = false;
    stack.length = 0;
    patch.length = 0;
    stack.push(start);
    seen[start] = 1;

    while (stack.length > 0) {
      const index = stack.pop() as number;
      const x = index % width;
      const y = (index - x) / width;

      patch.push(index);

      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        touchesEdge = true;
      }

      for (const next of [
        x > 0 ? index - 1 : -1,
        x < width - 1 ? index + 1 : -1,
        y > 0 ? index - width : -1,
        y < height - 1 ? index + width : -1,
      ]) {
        if (next < 0) {
          continue;
        }

        if (excluded[next]) {
          touchesEdge = true;
          continue;
        }

        if (!seen[next] && alpha[next] > 0) {
          seen[next] = 1;
          stack.push(next);
        }
      }
    }

    if (touchesEdge) {
      for (const index of patch) {
        alpha[index] = 0;
      }
    }
  }

  const inkXs: number[] = [];
  const inkYs: number[] = [];
  let inkR = 0;
  let inkG = 0;
  let inkB = 0;
  let solidInk = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      const value = alpha[index];

      if (value >= 0.5) {
        inkXs.push(x);
        inkYs.push(y);
      }

      if (value >= 0.95) {
        inkR += data[index * 4];
        inkG += data[index * 4 + 1];
        inkB += data[index * 4 + 2];
        solidInk += 1;
      }
    }
  }

  // Too little to be writing: a speck of dust, or a blank page.
  if (inkXs.length < Math.max(12, width * height * 0.0004)) {
    return null;
  }

  // Crop to the writing, leaving out the odd speck far from it.
  const sortedX = [...inkXs].sort((left, right) => left - right);
  const sortedY = [...inkYs].sort((left, right) => left - right);
  const pick = (values: number[], share: number) =>
    values[Math.min(values.length - 1, Math.floor(values.length * share))];
  const left0 = pick(sortedX, 0.002);
  const right0 = pick(sortedX, 0.998);
  const top0 = pick(sortedY, 0.002);
  const bottom0 = pick(sortedY, 0.998);
  const padding = Math.round(
    Math.max(right0 - left0, bottom0 - top0) * CROP_PADDING_SHARE,
  );
  const left = Math.max(0, left0 - padding);
  const top = Math.max(0, top0 - padding);
  const right = Math.min(width - 1, right0 + padding);
  const bottom = Math.min(height - 1, bottom0 + padding);
  const cropWidth = right - left + 1;
  const cropHeight = bottom - top + 1;

  // The pen's colour, darkened a little so it prints clearly. Without solid
  // ink to go by, near black.
  const darken = 0.75;
  const color =
    solidInk > 0
      ? [
          Math.round((inkR / solidInk) * darken),
          Math.round((inkG / solidInk) * darken),
          Math.round((inkB / solidInk) * darken),
        ]
      : [17, 17, 17];
  const out = new Uint8ClampedArray(cropWidth * cropHeight * 4);
  let inkPixels = 0;

  for (let y = 0; y < cropHeight; y += 1) {
    for (let x = 0; x < cropWidth; x += 1) {
      const value = alpha[(top + y) * width + (left + x)];
      const offset = (y * cropWidth + x) * 4;

      out[offset] = color[0];
      out[offset + 1] = color[1];
      out[offset + 2] = color[2];
      out[offset + 3] = Math.round(value * 255);

      if (value >= 0.5) {
        inkPixels += 1;
      }
    }
  }

  return {
    data: out,
    height: cropHeight,
    inkShare: inkPixels / (cropWidth * cropHeight),
    width: cropWidth,
  };
}

/** The size to scale a picture down to so it fits within the given box. */
export function fitWithin(
  width: number,
  height: number,
  maxWidth: number,
  maxHeight: number,
) {
  const scale = Math.min(1, maxWidth / width, maxHeight / height);

  return {
    height: Math.max(1, Math.round(height * scale)),
    width: Math.max(1, Math.round(width * scale)),
  };
}
