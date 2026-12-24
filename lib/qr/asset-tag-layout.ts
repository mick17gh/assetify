import type { PDFFont, PDFImage, PDFPage } from "pdf-lib";
import { fitPdfTextSize, lineBlockHeight, wrapPdfText } from "./tag-text";

export const ASSET_TAG_WIDTH = 220;
export const ASSET_TAG_HEIGHT = 128;
export const ASSET_TAGS_PER_PAGE = 20;

const PAD = 8;
const TEXT_GAP = 10;
const TEXT_RIGHT_PAD = 8;
const FULL_TEXT_WIDTH = ASSET_TAG_WIDTH - 16;
const FOOTER_SIZE = 8;
const FOOTER_BASELINE = 10;
const TEXT_FLOOR = 22;
const SIDE_QR_SIZE = 84;
const STACKED_QR_SIZE = 52;

export type AssetTagSource = { ain: string; name: string; branch: { name: string } };

export type AssetTagLayout = {
  stacked: boolean;
  qrSize: number;
  textX: number;
  textWidth: number;
  topPad: number;
  ainSize: number;
  ainLines: string[];
  nameSize: number;
  nameLines: string[];
  branchSize: number;
  branchLines: string[];
};

function textBlockHeight(layout: AssetTagLayout): number {
  return (
    lineBlockHeight(layout.ainLines.length, layout.ainSize, 2) +
    5 +
    lineBlockHeight(layout.nameLines.length, layout.nameSize, 3) +
    4 +
    lineBlockHeight(layout.branchLines.length, layout.branchSize, 2)
  );
}

function layoutHeight(layout: AssetTagLayout): number {
  if (layout.stacked) {
    return layout.topPad + textBlockHeight(layout) + TEXT_FLOOR;
  }
  return PAD + Math.max(layout.qrSize, textBlockHeight(layout)) + TEXT_FLOOR;
}

function buildLayout(
  asset: AssetTagSource,
  font: PDFFont,
  fontBold: PDFFont,
  options: {
    stacked: boolean;
    qrSize: number;
    textX: number;
    textWidth: number;
    topPad: number;
    nameSize: number;
    branchSize: number;
  },
): AssetTagLayout {
  const ainSize = fitPdfTextSize(asset.ain, fontBold, options.textWidth, 11, 7);
  return {
    stacked: options.stacked,
    qrSize: options.qrSize,
    textX: options.textX,
    textWidth: options.textWidth,
    topPad: options.topPad,
    ainSize,
    ainLines: wrapPdfText(asset.ain, fontBold, ainSize, options.textWidth),
    nameSize: options.nameSize,
    nameLines: wrapPdfText(asset.name, font, options.nameSize, options.textWidth),
    branchSize: options.branchSize,
    branchLines: wrapPdfText(`Branch: ${asset.branch.name}`, font, options.branchSize, options.textWidth),
  };
}

export function fitAssetTagLayout(asset: AssetTagSource, font: PDFFont, fontBold: PDFFont): AssetTagLayout {
  const attempts: Array<{
    stacked: boolean;
    qrSize: number;
    textX: number;
    textWidth: number;
    topPad: number;
    nameSize: number;
    branchSize: number;
  }> = [];

  const sideTextX = PAD + SIDE_QR_SIZE + TEXT_GAP;
  const sideTextWidth = ASSET_TAG_WIDTH - sideTextX - TEXT_RIGHT_PAD;

  for (let nameSize = 8.5; nameSize >= 6.5; nameSize -= 0.5) {
    attempts.push({
      stacked: false,
      qrSize: SIDE_QR_SIZE,
      textX: sideTextX,
      textWidth: sideTextWidth,
      topPad: PAD,
      nameSize,
      branchSize: 8,
    });
  }
  for (let branchSize = 7.5; branchSize >= 6; branchSize -= 0.5) {
    attempts.push({
      stacked: false,
      qrSize: SIDE_QR_SIZE,
      textX: sideTextX,
      textWidth: sideTextWidth,
      topPad: PAD,
      nameSize: 6.5,
      branchSize,
    });
  }
  for (const qrSize of [STACKED_QR_SIZE, 44, 36]) {
    const stackedTop = 6 + qrSize + 6;
    for (let nameSize = 8; nameSize >= 5; nameSize -= 0.5) {
      attempts.push({ stacked: true, qrSize, textX: 8, textWidth: FULL_TEXT_WIDTH, topPad: stackedTop, nameSize, branchSize: 7 });
    }
    for (let branchSize = 6.5; branchSize >= 5; branchSize -= 0.5) {
      attempts.push({ stacked: true, qrSize, textX: 8, textWidth: FULL_TEXT_WIDTH, topPad: stackedTop, nameSize: 5, branchSize });
    }
  }

  let fallback = buildLayout(asset, font, fontBold, attempts[attempts.length - 1]);
  for (const attempt of attempts) {
    const layout = buildLayout(asset, font, fontBold, attempt);
    fallback = layout;
    if (layoutHeight(layout) <= ASSET_TAG_HEIGHT) return layout;
  }
  return fallback;
}

function drawTextBlock(
  page: PDFPage,
  font: PDFFont,
  fontBold: PDFFont,
  layout: AssetTagLayout,
  x: number,
  firstBaseline: number,
) {
  let cursorY = firstBaseline;
  for (const line of layout.ainLines) {
    page.drawText(line, { x: x + layout.textX, y: cursorY, size: layout.ainSize, font: fontBold });
    cursorY -= layout.ainSize + 2;
  }
  cursorY -= 3;
  for (const line of layout.nameLines) {
    page.drawText(line, { x: x + layout.textX, y: cursorY, size: layout.nameSize, font });
    cursorY -= layout.nameSize + 3;
  }
  cursorY -= 1;
  for (const line of layout.branchLines) {
    page.drawText(line, { x: x + layout.textX, y: cursorY, size: layout.branchSize, font });
    cursorY -= layout.branchSize + 2;
  }
}

export function drawAssetTagText(
  page: PDFPage,
  font: PDFFont,
  fontBold: PDFFont,
  layout: AssetTagLayout,
  x: number,
  y: number,
) {
  const blockHeight = textBlockHeight(layout);
  let firstBaseline: number;
  if (layout.stacked) {
    firstBaseline = y + ASSET_TAG_HEIGHT - layout.topPad;
  } else {
    const areaTop = ASSET_TAG_HEIGHT - PAD;
    const areaBottom = TEXT_FLOOR;
    const areaHeight = areaTop - areaBottom;
    const pairHeight = Math.max(layout.qrSize, blockHeight);
    const pairTop = areaBottom + (areaHeight + pairHeight) / 2;
    const textTop = pairTop - (pairHeight - blockHeight) / 2;
    firstBaseline = y + textTop - layout.ainSize;
  }
  drawTextBlock(page, font, fontBold, layout, x, firstBaseline);

  const footer = "VortAsset QR Tag";
  const footerWidth = font.widthOfTextAtSize(footer, FOOTER_SIZE);
  page.drawText(footer, {
    x: x + (ASSET_TAG_WIDTH - footerWidth) / 2,
    y: y + FOOTER_BASELINE,
    size: FOOTER_SIZE,
    font,
  });
}

export function drawAssetTagQr(page: PDFPage, qrImage: PDFImage, layout: AssetTagLayout, x: number, y: number) {
  if (layout.stacked) {
    page.drawImage(qrImage, {
      x: x + (ASSET_TAG_WIDTH - layout.qrSize) / 2,
      y: y + ASSET_TAG_HEIGHT - 6 - layout.qrSize,
      width: layout.qrSize,
      height: layout.qrSize,
    });
    return;
  }

  const areaTop = ASSET_TAG_HEIGHT - PAD;
  const areaBottom = TEXT_FLOOR;
  const areaHeight = areaTop - areaBottom;
  const pairHeight = Math.max(layout.qrSize, textBlockHeight(layout));
  const pairTop = areaBottom + (areaHeight + pairHeight) / 2;
  const qrTop = pairTop - (pairHeight - layout.qrSize) / 2;
  page.drawImage(qrImage, {
    x: x + PAD,
    y: y + qrTop - layout.qrSize,
    width: layout.qrSize,
    height: layout.qrSize,
  });
}

export function assetTagLayoutFits(layout: AssetTagLayout): boolean {
  return layoutHeight(layout) <= ASSET_TAG_HEIGHT;
}
