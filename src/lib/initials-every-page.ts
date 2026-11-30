// Places an initials field for every signer on every page of a document, in
// one step, the way a contract is initialled page by page.
//
// The boxes go in the bottom-right corner of each page, one per signer in
// signing order, laid out from the right edge towards the left. When a page
// is too narrow for all of them, the rest start a new row above. Sizes are
// set in PDF points and turned into the editor's page-relative units per
// page. They never go below the share of the page at which the editor and
// the signing page print a field's name inside it, so every box reads
// "Initials" on a landscape page too.
//
// A signer who already has initials on a page is left alone on that page, so
// running it twice adds nothing.

export type InitialsPage = {
  heightPt: number;
  pageNumber: number;
  widthPt: number;
};

export type InitialsRect = {
  height: number;
  page: number;
  signerId: string;
  width: number;
  x: number;
  y: number;
};

type ExistingField = {
  page: number;
  signerId: string;
  type: string;
};

export const INITIALS_BOX_WIDTH_PT = 84;
export const INITIALS_BOX_HEIGHT_PT = 44;
// Just above the smallest field, as a share of the page, that still shows
// its name (compactFieldWidthThreshold and compactFieldHeightThreshold in
// the editor and on the signing page).
export const INITIALS_MIN_WIDTH_SHARE = 0.125;
export const INITIALS_MIN_HEIGHT_SHARE = 0.05;
export const INITIALS_MARGIN_PT = 24;
export const INITIALS_GAP_PT = 8;

function round(value: number) {
  return Math.round(value * 1_000_000) / 1_000_000;
}

/**
 * The initials boxes to add: one per signer per page, except where that
 * signer already has initials on that page.
 */
export function planInitialsOnEveryPage(input: {
  existingFields: readonly ExistingField[];
  pages: readonly InitialsPage[];
  signerIds: readonly string[];
}): InitialsRect[] {
  const { existingFields, pages, signerIds } = input;
  const alreadyInitialled = new Set(
    existingFields
      .filter((field) => field.type === "initials")
      .map((field) => `${field.page}:${field.signerId}`),
  );
  const planned: InitialsRect[] = [];

  if (signerIds.length === 0) {
    return planned;
  }

  for (const page of pages) {
    if (!(page.widthPt > 0) || !(page.heightPt > 0)) {
      continue;
    }

    const baseWidthPt = Math.max(
      INITIALS_BOX_WIDTH_PT,
      page.widthPt * INITIALS_MIN_WIDTH_SHARE,
    );
    const baseHeightPt = Math.max(
      INITIALS_BOX_HEIGHT_PT,
      page.heightPt * INITIALS_MIN_HEIGHT_SHARE,
    );
    // Shrink the boxes on a very small page so at least one fits.
    const scale = Math.min(
      1,
      Math.max(0.2, (page.widthPt - 2 * INITIALS_MARGIN_PT) / baseWidthPt),
      Math.max(0.2, (page.heightPt - 2 * INITIALS_MARGIN_PT) / baseHeightPt),
    );
    const boxWidthPt = baseWidthPt * scale;
    const boxHeightPt = baseHeightPt * scale;
    const marginPt = Math.min(INITIALS_MARGIN_PT, page.widthPt * 0.05);
    const gapPt = INITIALS_GAP_PT * scale;
    const perRow = Math.max(
      1,
      Math.floor((page.widthPt - 2 * marginPt + gapPt) / (boxWidthPt + gapPt)),
    );

    signerIds.forEach((signerId, index) => {
      if (alreadyInitialled.has(`${page.pageNumber}:${signerId}`)) {
        return;
      }

      const column = index % perRow;
      const row = Math.floor(index / perRow);
      const rightPt = page.widthPt - marginPt - column * (boxWidthPt + gapPt);
      const bottomPt = page.heightPt - marginPt - row * (boxHeightPt + gapPt);
      const xPt = Math.max(0, rightPt - boxWidthPt);
      const yPt = Math.max(0, bottomPt - boxHeightPt);

      planned.push({
        height: round(Math.min(1, boxHeightPt / page.heightPt)),
        page: page.pageNumber,
        signerId,
        width: round(Math.min(1, boxWidthPt / page.widthPt)),
        x: round(xPt / page.widthPt),
        y: round(yPt / page.heightPt),
      });
    });
  }

  return planned;
}
