import { getDocumentProxy } from "unpdf";

function cleanText(text) {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n(?!\n)/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function extractPages(buffer) {
  const doc = await getDocumentProxy(new Uint8Array(buffer));
  try {
    const pages = [];
    for (let index = 1; index <= doc.numPages; index += 1) {
      const page = await doc.getPage(index);
      const content = await page.getTextContent();
      const raw = content.items
        .map((item) => {
          const value = item.str ?? "";
          return item.hasEOL ? `${value}\n` : value;
        })
        .join("");
      pages.push({ page: index, text: cleanText(raw) });
    }
    return pages;
  } finally {
      if (typeof doc.cleanup === "function") await doc.cleanup();
    }
  }
