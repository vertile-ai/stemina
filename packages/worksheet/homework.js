import { downloadWorksheet } from "./index.js";
export { downloadWorksheet };

function element(tag, text, style = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.style.cssText = style;
  return node;
}
const marks = n => n + (n === 1 ? " mark" : " marks");

export async function downloadHomework(record, renderMarkdown, renderFigure) {
  const type = record.assessmentType || "homework";
  const exam = type === "exam";
  const test = type === "test";
  const total = record.questions.reduce((sum, q) => sum + q.marks, 0);
  const heading = element("header", "");
  const blocks = [heading];
  const title = record.title.replace(new RegExp("^" + type + "\\s*\\|\\s*", "i"), "") || record.title;
  const facts = record.questions.length + " questions  ·  " + marks(total) + (record.due ? "  ·  Due " + record.due : "");
  if (exam) {
    heading.style.cssText = "text-align:center;border-top:5px double #18202b;padding-top:12px";
    heading.append(element("div", "STEMINA   /   EXAMINATION PAPER", "font:bold 12px Arial;letter-spacing:3px"),
      element("h1", title, "margin:8px 0;font: bold 36px/1.1 Georgia,serif"), element("div", facts, "font:16px Georgia,serif"));
    const fields = element("div", "", "display:flex;align-items:center;gap:18px;text-align:left;border-block:1px solid #28313b;padding:16px 0;margin:14px 0;font:bold 14px Arial");
    for (const [label, flex] of [["Name",3],["Date",2],["Score",1.4]]) {
      const field = element("div", "", "display:flex;align-items:end;gap:6px;flex:"+flex);
      field.append(element("span", label), element("span","","flex:1;border-bottom:1px solid #263344;height:18px"));
      if (label === "Score") field.append(element("span", "/ "+total));
      fields.append(field);
    }
    heading.append(fields, element("p","Answer all questions. Show your working and include units where required.","text-align:left;margin:0 0 12px;font:italic 16px Georgia,serif"));
  } else if (test) {
    heading.style.cssText = "background:#162d48;color:white;border-bottom:6px solid #ea9760;padding:18px 22px";
    heading.append(element("div","STEMINA   /   TOPIC TEST","font:bold 12px monospace;letter-spacing:3px;color:#f7bc8d"),
      element("h1",title,"font:bold 34px/1.15 Arial;margin:8px 0;color:white"),element("div",facts,"font:14px monospace;color:white"));
  } else {
    heading.style.cssText = "border-radius:20px 20px 4px 4px;background:#e2efe7;border-left:9px solid #287454;padding:18px 22px";
    heading.append(element("div","STEMINA   /   HOMEWORK","font:bold 12px Arial;letter-spacing:2px;color:#206046"),
      element("h1",title,"margin:7px 0;font:italic bold 34px/1.12 Georgia,serif;color:#183f32"),element("div",facts,"color:#315749;font:15px Arial"));
  }
  function writingSpace(parent, points, extended) {
    const count = exam ? Math.min(16, Math.max(extended ? 8 : 4, points * 2)) : test ? Math.min(8, points + 1) : Math.min(6, points + 1);
    for (let i=0;i<count;i++) parent.append(element("div", "", "height:"+(exam ? 30 : 24)+"px;border-bottom:1px "+(test ? "dotted #8092a4" : exam ? "solid #b1b5b8" : "solid #b0c9b9")));
  }
  for (const [index, q] of record.questions.entries()) {
    const section = element("section","","padding-top:12px");
    blocks.push(section);
    const body = element("div","");
    if (test) {
      section.style.cssText += ";display:flex;gap:16px;border-bottom:1px solid #c6d0d8";
      const gutter = element("div","","width:58px;flex:none;border-right:2px solid #cf7944;text-align:center");
      gutter.append(element("div",String(index+1).padStart(2,"0"),"font:bold 28px monospace;color:#193952"),element("div",marks(q.marks),"font:12px monospace"));
      body.style.cssText = "flex:1;min-width:0";
      section.append(gutter);
    } else {
      const label = element("div","","display:flex;align-items:center;justify-content:space-between;margin-bottom:5px");
      if (exam) {
        label.style.cssText += ";border-top:1px solid #263344;padding-top:8px;font:bold 19px Georgia,serif";
        label.append(element("span","Question "+(index+1)),element("span","["+marks(q.marks)+"]","font:italic 16px Georgia,serif"));
      } else {
        body.style.cssText = "background:#f6faf7;border:1px solid #cbded2;border-radius:12px;padding:12px 16px";
        label.append(element("span","Practice "+(index+1),"font:bold 16px Arial;color:#206046"),element("span",marks(q.marks),"color:#3c6553;font:13px Arial"));
      }
      body.append(label);
    }
    section.append(body);
    body.append(await renderMarkdown(q.prompt));
    if (q.figure && renderFigure) body.append(renderFigure(q.figure));
    if (q.kind === "multi") body.append(element("div","Select all correct options.","font:italic 14px Georgia,serif;margin:5px 0"));
    for (const [i, option] of (q.options || []).entries()) {
      const row = element("div","","display:flex;gap:8px;align-items:baseline;margin:3px 0");
      row.append(element("b",String.fromCharCode(65+i),test ? "font:bold 13px monospace;color:#193952" : "font:bold 14px Arial"));
      row.append(q.optionFigures?.[i] && renderFigure ? renderFigure(q.optionFigures[i]) : await renderMarkdown(option));
      body.append(row);
    }
    for (const part of q.parts || []) {
      body.append(await renderMarkdown("("+part.label+") "+part.prompt+" ("+marks(part.marks)+")"));
      writingSpace(body,part.marks,false);
    }
    if (!q.options?.length && !q.parts?.length) writingSpace(body,q.marks,q.kind==="extended");
  }
  await downloadWorksheet(record.title, blocks);
}
