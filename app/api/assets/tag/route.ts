import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { PERMISSION_KEYS } from "@/constants";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/permissions";
import {
  ASSET_TAG_HEIGHT,
  ASSET_TAG_WIDTH,
  ASSET_TAGS_PER_PAGE,
  drawAssetTagQr,
  drawAssetTagText,
  fitAssetTagLayout,
} from "@/lib/qr/asset-tag-layout";
import { buildAssetQrUrl } from "@/lib/qr/payload";
import { getRequiredSession } from "@/lib/session";
import { isQrLocationScanningEnabled } from "@/lib/organization-settings";

export const runtime = "nodejs";

function parseAssetIds(url: URL): string[] {
  const single = url.searchParams.get("assetId");
  const many = (url.searchParams.get("ids") ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return single ? [single] : many.slice(0, ASSET_TAGS_PER_PAGE);
}

export async function GET(request: Request) {
  try {
    const session = await getRequiredSession();
    assertPermission(session.role, PERMISSION_KEYS.ASSET_READ);
    if (!session.organizationId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const enabled = await isQrLocationScanningEnabled(session.organizationId);
    if (!enabled) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const requestUrl = new URL(request.url);
    const ids = parseAssetIds(requestUrl);
    if (ids.length === 0) return NextResponse.json({ error: "assetId or ids query param required" }, { status: 400 });

    const assets = await db.asset.findMany({
      where: { id: { in: ids }, organizationId: session.organizationId },
      select: { id: true, ain: true, name: true, branch: { select: { name: true } } },
      orderBy: { updatedAt: "desc" },
    });

    if (assets.length === 0) return NextResponse.json({ error: "No matching assets found" }, { status: 404 });

    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const marginX = 24;
    const marginY = 24;
    const gapX = 18;
    const gapY = 14;
    const singleTag = assets.length === 1;
    const columns = singleTag ? 1 : 2;
    const pageWidth = marginX * 2 + ASSET_TAG_WIDTH * columns + gapX * (columns - 1);
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? requestUrl.origin;

    for (const [index, asset] of assets.entries()) {
      const pageIndex = Math.floor(index / ASSET_TAGS_PER_PAGE);
      const withinPage = index % ASSET_TAGS_PER_PAGE;
      const col = withinPage % columns;
      const row = Math.floor(withinPage / columns);
      const pageRows = singleTag ? 1 : Math.ceil(Math.min(assets.length - pageIndex * ASSET_TAGS_PER_PAGE, ASSET_TAGS_PER_PAGE) / columns);
      const currentPageHeight = marginY * 2 + ASSET_TAG_HEIGHT * pageRows + gapY * Math.max(0, pageRows - 1);
      while (pdf.getPageCount() <= pageIndex) pdf.addPage([pageWidth, currentPageHeight]);
      const page = pdf.getPage(pageIndex);

      const x = marginX + col * (ASSET_TAG_WIDTH + gapX);
      const y = currentPageHeight - marginY - ASSET_TAG_HEIGHT - row * (ASSET_TAG_HEIGHT + gapY);

      page.drawRectangle({
        x,
        y,
        width: ASSET_TAG_WIDTH,
        height: ASSET_TAG_HEIGHT,
        borderWidth: 1,
        borderColor: rgb(0.77, 0.82, 0.87),
      });

      const qrValue = buildAssetQrUrl(asset.id, baseUrl);
      const qrDataUrl = await QRCode.toDataURL(qrValue, { margin: 0, width: 180 });
      const pngBytes = Buffer.from(qrDataUrl.replace(/^data:image\/png;base64,/, ""), "base64");
      const qrImage = await pdf.embedPng(pngBytes);
      const layout = fitAssetTagLayout(asset, font, fontBold);
      drawAssetTagQr(page, qrImage, layout, x, y);
      drawAssetTagText(page, font, fontBold, layout, x, y);
    }

    const buffer = await pdf.save();
    const filename = `asset-tags-${new Date().toISOString().slice(0, 10)}.pdf`;
    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "Unable to generate asset tags" }, { status: 500 });
  }
}
