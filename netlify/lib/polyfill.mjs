// unpdf/pdfjs expects the standard Iterator global on newer Node runtimes.
// Netlify's Node 20 functions runtime does not define it, so provide a
// minimal constructor before pdf.js is evaluated.
if (typeof globalThis.Iterator === "undefined") {
  globalThis.Iterator = class Iterator {};
}