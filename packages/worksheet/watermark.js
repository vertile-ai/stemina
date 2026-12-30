async function request(body) {
  const response = await fetch("/api/worksheet/watermark", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  if (!response.ok) throw Error("Could not authenticate this PDF copy. Please try again.");
  return response.json();
}

export async function stampAndSave(pdf, title, filename) {
  const { token, reference } = await request({ title });
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.saveGraphicsState();
    pdf.setGState(new pdf.GState({ opacity: 0.12 }));
    pdf.setTextColor(60, 74, 83);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text("STEMINA  /  " + reference, 135, 148, { angle: 18 });
    pdf.restoreGraphicsState();
    pdf.setDrawColor(176, 184, 190);
    pdf.line(15, 269, 195, 269);
    pdf.setTextColor(55, 66, 75);
    pdf.setFontSize(10);
    pdf.text("STEMINA", 15, 276);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.text("COPY " + reference + "   /   PAGE " + page + " OF " + pages, 15, 282);
  }

  const bytes = new Uint8Array(pdf.output("arraybuffer"));
  if (new TextDecoder().decode(bytes.subarray(-6)) !== "\n%%EOF") throw Error("Unexpected PDF trailer.");
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const digest = Array.from(hash, byte => byte.toString(16).padStart(2, "0")).join("");
  const { seal } = await request({ token, digest });
  const file = new Blob([bytes.subarray(0, -5), "%STEMINA-1 " + token + " " + seal + "\n%%EOF"], { type: "application/pdf" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
