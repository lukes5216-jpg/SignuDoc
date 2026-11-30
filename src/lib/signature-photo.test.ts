import assert from "node:assert/strict";
import test from "node:test";

import { extractSignatureInk, fitWithin } from "./signature-photo.ts";

type Painter = (x: number, y: number) => [number, number, number] | null;

function makePhoto(
  width: number,
  height: number,
  paper: (x: number, y: number) => number,
  ink: Painter,
) {
  const data = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      const color = ink(x, y);
      const p = paper(x, y);

      data[offset] = color ? color[0] : p;
      data[offset + 1] = color ? color[1] : p;
      data[offset + 2] = color ? color[2] : p;
      data[offset + 3] = 255;
    }
  }

  return { data, height, width };
}

// A stroke: a thick band along a sine wave from x=100 to x=300.
const blueStroke: Painter = (x, y) =>
  x >= 100 && x <= 300 && Math.abs(y - (150 + 30 * Math.sin(x / 20))) < 4
    ? [20, 40, 140]
    : null;

test("finds the writing and crops to it", () => {
  const photo = makePhoto(400, 300, () => 235, blueStroke);
  const ink = extractSignatureInk(photo);

  assert.ok(ink);
  // Roughly the stroke's extent, 200 wide and about 70 high, plus padding.
  assert.ok(ink.width >= 200 && ink.width <= 230, `width ${ink.width}`);
  assert.ok(ink.height >= 60 && ink.height <= 100, `height ${ink.height}`);
});

test("makes the paper transparent and keeps the pen's colour", () => {
  const photo = makePhoto(400, 300, () => 235, blueStroke);
  const ink = extractSignatureInk(photo);

  assert.ok(ink);
  let transparent = 0;
  let opaque = 0;

  for (let i = 0; i < ink.width * ink.height; i += 1) {
    const a = ink.data[i * 4 + 3];

    if (a === 0) transparent += 1;
    if (a === 255) {
      opaque += 1;
      // Blue stays blue.
      assert.ok(ink.data[i * 4 + 2] > ink.data[i * 4]);
    }
  }

  assert.ok(transparent > opaque);
  assert.ok(opaque > 100);
});

test("copes with uneven light across the page", () => {
  // Paper fading from bright on the left to a shadow on the right.
  const photo = makePhoto(
    400,
    300,
    (x) => Math.round(245 - x * 0.3),
    (x, y) => {
      const stroke = blueStroke(x, y);

      return stroke ? [20, 20, 20] : null;
    },
  );
  const ink = extractSignatureInk(photo);

  assert.ok(ink);
  // The shadow on the right is not taken for ink: the crop stays on the
  // stroke instead of running to the edge of the photo.
  assert.ok(ink.width <= 230, `width ${ink.width}`);
  assert.ok(ink.inkShare < 0.5);
});

test("a dark border around the paper is not ink", () => {
  const photo = makePhoto(
    400,
    300,
    (x, y) => (x < 20 || y < 20 || x > 380 || y > 280 ? 40 : 230),
    blueStroke,
  );
  const ink = extractSignatureInk(photo);

  assert.ok(ink);
  assert.ok(ink.width <= 230, `width ${ink.width}`);
  assert.ok(ink.height <= 100, `height ${ink.height}`);
});

test("a blank page has no signature", () => {
  assert.equal(
    extractSignatureInk(
      makePhoto(
        300,
        200,
        () => 230,
        () => null,
      ),
    ),
    null,
  );
  assert.equal(
    extractSignatureInk(
      makePhoto(
        1,
        1,
        () => 230,
        () => null,
      ),
    ),
    null,
  );
});

test("fitWithin only ever scales down", () => {
  assert.deepEqual(fitWithin(2000, 500, 1000, 400), {
    height: 250,
    width: 1000,
  });
  assert.deepEqual(fitWithin(300, 100, 1000, 400), { height: 100, width: 300 });
});

test("keeps every stroke of a signature, steep or crossing, with a dark table in view", () => {
  // Two strokes: a tight wave and a long curve, 9px wide, as in a phone photo
  // scaled down, with a dark table along the bottom.
  const wave = (x: number, y: number) =>
    x >= 150 && x <= 650 && Math.abs(y - (260 - 60 * Math.sin(x / 18))) < 4.5;
  const curve = (x: number, y: number) =>
    x >= 200 && x <= 600 && Math.abs(y - (330 - (x - 400) ** 2 / 2000)) < 4.5;
  const photo = makePhoto(
    800,
    500,
    (x, y) => (y > 440 ? 45 : Math.round(235 - x * 0.08)),
    (x, y) => (wave(x, y) || curve(x, y) ? [30, 45, 120] : null),
  );
  const ink = extractSignatureInk(photo);

  assert.ok(ink);
  // Both strokes are kept: the crop spans the wave's full width and runs
  // from the wave's top to the curve's bottom, and stops above the table.
  assert.ok(ink.width >= 500 && ink.width <= 560, `width ${ink.width}`);
  assert.ok(ink.height >= 125 && ink.height <= 200, `height ${ink.height}`);
});
