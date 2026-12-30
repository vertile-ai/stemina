import { stampAndSave } from "./watermark.js";
import { getFontEmbedCSS, toSvg } from "html-to-image";
import { jsPDF } from "jspdf";

/** Each element is a printed block (prompt, figure, choice or part) in reading order. */
export async function downloadWorksheet(title, blocks) {
  const sheet = document.createElement("div");
  sheet.dataset.theme = "light";
  sheet.setAttribute("aria-hidden", "true");
  sheet.style.cssText = "position:fixed;left:-10000px;top:0;width:680px;background:white;color:black;font:16px/1.45 Arial,sans-serif;";
  sheet.append(...blocks);
  document.body.append(sheet);
  try {
    await Promise.all([...sheet.querySelectorAll("img")].map(img => {
      img.loading = "eager";
      return img.decode();
    }));
    await document.fonts.ready;
    // The image needs only KaTeX's visible HTML, not its second, screen-reader-only copy.
    for (const node of sheet.querySelectorAll(".katex-mathml")) node.remove();
    // SVG children can lose their theme classes when embedded in a standalone image.
    for (const shape of sheet.querySelectorAll("svg [class]")) {
      const style = getComputedStyle(shape);
      shape.style.fill = style.fill;
      shape.style.stroke = style.stroke;
    }
    // Filtering by format in html-to-image drops some KaTeX faces, including Main Regular.
    const fontEmbedCSS = await getFontEmbedCSS(sheet);
    const pdf = new jsPDF({ format: "a4", compress: true });
    pdf.setProperties({ title });
    // Pack blocks at their laid-out heights before capturing each page, so a long bank needs one image per page.
    const maxHeight = 900;
    let group;
    let used = maxHeight;
    const pages = [];
    // Keep a section together when it fits. Longer sections break between questions.
    for (const block of blocks) {
      block.style.margin = "0";
      block.style.paddingBottom = "7px";
    }
    const units = blocks.flatMap(block =>
      block.hasAttribute("data-worksheet-group") && block.getBoundingClientRect().height > maxHeight
        ? [...block.children] : block);
    for (const block of units) {
      const height = block.getBoundingClientRect().height;
      if (!group || used + height > maxHeight) {
        group = document.createElement("div");
        sheet.append(group);
        pages.push(group);
        used = 0;
      }
      group.append(block);
      used += height;
    }
    let pageCount = 0;
    for (const page of pages) {
      const img = new Image();
      img.src = await toSvg(page, { fontEmbedCSS, backgroundColor: "white" });
      await img.decode();
      for (let top = 0; top < img.height; top += maxHeight) {
        const height = Math.min(maxHeight, img.height - top);
        const canvas = document.createElement("canvas");
        canvas.width = img.width * 2;
        canvas.height = height * 2;
        canvas.getContext("2d").drawImage(img, 0, top, img.width, height, 0, 0, canvas.width, canvas.height);
        if (pageCount++) pdf.addPage();
        pdf.addImage(canvas, "PNG", 15, 17, 180, height * 180 / img.width);
      }
    }
    await stampAndSave(pdf, title, (title.replace(/[^\p{L}\p{N} ._-]/gu, "-").trim() || "Questions") + ".pdf");
  } finally {
    sheet.remove();
  }
}
