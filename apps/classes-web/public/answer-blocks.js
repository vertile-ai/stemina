// Tables and code use the same Markdown fields as the surrounding answer.
export function editBlock(kind, source, apply) {
  const table = kind === "table";
  const dialog = document.createElement("dialog");
  dialog.className = "formula-dialog block-dialog";
  const title = (source ? "Edit " : "Insert ") + kind;
  dialog.setAttribute("aria-label", title);
  dialog.innerHTML = `<div class="formula-body">
    <div class="formula-head"><h2>${title}</h2><button type="button" class="formula-close" data-track="block.cancel" aria-label="Cancel">×</button></div>
    ${table ? '<p class="formula-help">Use the first row for headings.</p><div class="cell-grid"></div><div class="row-actions"><button type="button" class="btn ghost sm" data-track="block.row">+ Row</button><button type="button" class="btn ghost sm" data-track="block.column">+ Column</button></div>'
      : '<textarea rows="8" aria-label="Code" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Type or paste your code"></textarea>'}
    <div class="row-actions">
      ${source ? '<button type="button" class="btn ghost" data-track="block.remove">Remove</button>' : ""}
      <button type="button" class="btn" data-track="block.apply">${source ? "Update" : "Insert"}</button>
    </div></div>`;
  document.body.append(dialog);
  dialog.onclose = () => dialog.remove();
  const commit = value => { dialog.close(); apply(value); };
  dialog.querySelector('[data-track="block.cancel"]').onclick = () => dialog.close();
  const remove = dialog.querySelector('[data-track="block.remove"]');
  if (remove) remove.onclick = () => commit("");
  const save = dialog.querySelector('[data-track="block.apply"]');
  if (table) {
    const grid = dialog.querySelector(".cell-grid");
    const rows = source ? source.trim().split("\n").filter((_, i) => i !== 1).map(row =>
      row.slice(1, -1).split(/(?<!\\)\|/).map(cell => cell.trim().replaceAll("\\|", "|"))) : [["", ""], ["", ""], ["", ""]];
    const addCell = (row, value) => {
      const cell = document.createElement("input");
      cell.value = value;
      cell.placeholder = row === grid.firstChild ? "Heading" : "";
      cell.setAttribute("aria-label", "Row " + ([...grid.children].indexOf(row) + 1) + ", column " + (row.children.length + 1));
      row.append(cell);
    };
    const addRow = values => {
      const row = document.createElement("div");
      grid.append(row);
      values.forEach(value => addCell(row, value));
    };
    rows.forEach(addRow);
    dialog.querySelector('[data-track="block.row"]').onclick = () => {
      addRow(Array(grid.firstChild.children.length).fill(""));
      grid.lastChild.firstChild.focus();
    };
    dialog.querySelector('[data-track="block.column"]').onclick = () => {
      for (const row of grid.children) addCell(row, "");
      grid.firstChild.lastChild.focus();
    };
    save.onclick = () => {
      const rows = [...grid.children].map(row => [...row.children].map(cell => cell.value.trim().replaceAll("|", "\\|")));
      while (rows.length > 2 && rows.at(-1).every(cell => !cell)) rows.pop();
      while (rows[0].length > 1 && rows.every(row => !row.at(-1))) rows.forEach(row => row.pop());
      rows.splice(1, 0, rows[0].map(() => "---"));
      commit(rows.map(row => "| " + row.join(" | ") + " |").join("\n"));
    };
  } else {
    const code = dialog.querySelector("textarea");
    if (source) code.value = source.trim().split("\n").slice(1, -1).join("\n");
    save.onclick = () => {
      const fence = "`".repeat(Math.max(3, ...[...code.value.matchAll(/`+/g)].map(m => m[0].length + 1)));
      commit(code.value.trim() ? fence + "\n" + code.value + "\n" + fence : "");
    };
  }
  dialog.showModal();
  dialog.querySelector("input,textarea").focus();
}
