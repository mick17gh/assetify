import type { PDFFont } from "pdf-lib";

export function wrapPdfText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [""];

  const lines: string[] = [];
  let current = "";

  const flush = () => {
    if (current) {
      lines.push(current);
      current = "";
    }
  };

  const breakLongWord = (word: string) => {
    let chunk = "";
    for (const char of word) {
      const trial = chunk + char;
      if (!chunk || font.widthOfTextAtSize(trial, size) <= maxWidth) {
        chunk = trial;
      } else {
        lines.push(chunk);
        chunk = char;
      }
    }
    return chunk;
  };

  for (const word of normalized.split(" ")) {
    const trial = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(trial, size) <= maxWidth) {
      current = trial;
      continue;
    }
    flush();
    current = font.widthOfTextAtSize(word, size) <= maxWidth ? word : breakLongWord(word);
  }

  flush();
  return lines.length > 0 ? lines : [normalized];
}

export function fitPdfTextSize(
  text: string,
  font: PDFFont,
  maxWidth: number,
  preferredSize: number,
  minSize: number,
): number {
  let size = preferredSize;
  while (size > minSize && font.widthOfTextAtSize(text, size) > maxWidth) {
    size -= 0.5;
  }
  return size;
}

export function lineBlockHeight(lineCount: number, size: number, gap: number): number {
  if (lineCount <= 0) return 0;
  return lineCount * size + Math.max(0, lineCount - 1) * gap;
}
