import assert from "node:assert/strict";
import test from "node:test";

import { planInitialsOnEveryPage } from "./initials-every-page.ts";

const a4 = { heightPt: 842, widthPt: 595 };

test("places one box per signer on every page", () => {
  const planned = planInitialsOnEveryPage({
    existingFields: [],
    pages: [1, 2, 3].map((pageNumber) => ({ ...a4, pageNumber })),
    signerIds: ["s1", "s2"],
  });

  assert.equal(planned.length, 6);
  for (const pageNumber of [1, 2, 3]) {
    const onPage = planned.filter((rect) => rect.page === pageNumber);
    assert.deepEqual(
      onPage.map((rect) => rect.signerId),
      ["s1", "s2"],
    );
  }
});

test("boxes stay on the page and do not overlap", () => {
  const signerIds = Array.from({ length: 12 }, (_, index) => `s${index}`);
  const planned = planInitialsOnEveryPage({
    existingFields: [],
    pages: [{ ...a4, pageNumber: 1 }],
    signerIds,
  });

  assert.equal(planned.length, 12);
  for (const rect of planned) {
    assert.ok(rect.x >= 0 && rect.y >= 0);
    assert.ok(rect.x + rect.width <= 1);
    assert.ok(rect.y + rect.height <= 1);
  }
  for (const [i, left] of planned.entries()) {
    for (const right of planned.slice(i + 1)) {
      const overlaps =
        left.x < right.x + right.width &&
        right.x < left.x + left.width &&
        left.y < right.y + right.height &&
        right.y < left.y + left.height;
      assert.equal(overlaps, false);
    }
  }
});

test("the first signer sits in the bottom-right corner", () => {
  const [first, second] = planInitialsOnEveryPage({
    existingFields: [],
    pages: [{ ...a4, pageNumber: 1 }],
    signerIds: ["s1", "s2"],
  });

  assert.ok(first.x + first.width > 0.9);
  assert.ok(first.y + first.height > 0.9);
  assert.ok(second.x < first.x);
  assert.equal(second.y, first.y);
});

test("boxes are big enough to show their name, portrait or landscape", () => {
  for (const size of [a4, { heightPt: 595, widthPt: 842 }]) {
    const [rect] = planInitialsOnEveryPage({
      existingFields: [],
      pages: [{ ...size, pageNumber: 1 }],
      signerIds: ["s1"],
    });

    assert.ok(rect.width >= 0.12);
    assert.ok(rect.height >= 0.045);
  }
});

test("skips pages a signer has already initialled", () => {
  const planned = planInitialsOnEveryPage({
    existingFields: [
      { page: 2, signerId: "s1", type: "initials" },
      { page: 1, signerId: "s2", type: "signature" },
    ],
    pages: [1, 2].map((pageNumber) => ({ ...a4, pageNumber })),
    signerIds: ["s1", "s2"],
  });

  assert.deepEqual(
    planned.map((rect) => `${rect.page}:${rect.signerId}`),
    ["1:s1", "1:s2", "2:s2"],
  );
});

test("running it again adds nothing", () => {
  const pages = [1, 2].map((pageNumber) => ({ ...a4, pageNumber }));
  const first = planInitialsOnEveryPage({
    existingFields: [],
    pages,
    signerIds: ["s1"],
  });
  const second = planInitialsOnEveryPage({
    existingFields: first.map((rect) => ({ ...rect, type: "initials" })),
    pages,
    signerIds: ["s1"],
  });

  assert.equal(second.length, 0);
});

test("handles no signers and tiny pages", () => {
  assert.equal(
    planInitialsOnEveryPage({
      existingFields: [],
      pages: [{ ...a4, pageNumber: 1 }],
      signerIds: [],
    }).length,
    0,
  );

  const [tiny] = planInitialsOnEveryPage({
    existingFields: [],
    pages: [{ heightPt: 40, pageNumber: 1, widthPt: 60 }],
    signerIds: ["s1"],
  });
  assert.ok(tiny.x >= 0 && tiny.y >= 0);
  assert.ok(tiny.x + tiny.width <= 1 && tiny.y + tiny.height <= 1);
});
