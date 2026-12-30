// The tutor owns the order on each learner's enrolled subject.
import { emptyState, esc, fileList, iconButton, ms, shortDate, subjectOf } from "./ui.js";

export function topicManager(student, subject) {
  const back = '<a href="#/students/' + esc(student.id) + '">' + esc(student.name) + '</a>';
  if (!student.subjects.includes(subject)) return '<p>Choose an enrolled subject.</p>';
  const topics = student.topicOrder[subject] || [];
  return `<div class="crumb">${back}${ms("chevron_right")}Topics</div>
    <h1>${esc(subjectOf(subject).label)} topics</h1>
    <form id="topic-order" class="topic-plan" data-student="${esc(student.id)}" data-subject="${esc(subject)}">
      <div class="topic-add"><label>Topic name<input name="name" maxlength="160" placeholder="New topic"></label>
      ${iconButton("add", "Add topic", { type: "submit", primary: true, small: false })}</div>
      <ol class="topic-sequence">${topics.map((name, i) => `<li><span>${esc(name)}</span><div>
        ${[-1, 1].map(move => {
          const label = "Move " + name + (move < 0 ? " up" : " down");
          return `<button type="submit" class="btn ghost ib" data-track="topics.move:${move < 0 ? "up" : "down"}" data-name="${esc(name)}" data-move="${move}" aria-label="${esc(label)}" title="${esc(label)}" ${i + move < 0 || i + move >= topics.length ? "disabled" : ""}>${ms(move < 0 ? "arrow_upward" : "arrow_downward")}</button>`;
        }).join("")}</div></li>`).join("")}</ol></form>`;
}

export function subjectDirectory(student, subject, classes) {
  const keys = student?.subjects || [];
  if (!keys.includes(subject)) return `<h1>Subjects</h1>${keys.length ? `<div class="subject-grid">${keys.map(key => {
    const s = subjectOf(key);
    return `<a class="subject-link" href="#/subjects/${esc(key)}">${ms(s.icon)}<strong>${esc(s.label)}</strong>${ms("chevron_right")}</a>`;
  }).join("")}</div>` : emptyState({ art: "subjects", icon: "school", title: "No subjects yet", body: "Your tutor adds your subjects when they enrol you." })}`;
  const groups = new Map((student.topicOrder[subject] || []).map(t => [t, { lessons: [], homework: [] }]));
  const group = topic => {
    if (!groups.has(topic)) groups.set(topic, { lessons: [], homework: [] });
    return groups.get(topic);
  };
  for (const c of classes.filter(c => c.subject === subject)) {
    const topic = c.topic || "";
    group(topic).lessons.push(c);
    if (c.state !== "none") {
      for (const key of new Set([topic, ...c.questions.map(q => q.topic || topic)].filter(Boolean)))
        group(key).homework.push(c);
      if (!topic && !c.questions.some(q => q.topic)) group("").homework.push(c);
    }
  }
  const link = (c, screen) => `<a class="row" href="#/${screen}/${esc(c.id)}"><b>${esc(c.title)}</b><small>${esc(shortDate(c.date))}</small></a>`;
  return `<div class="crumb"><a href="#/subjects">Subjects</a>${ms("chevron_right")}${esc(subjectOf(subject).label)}</div>
    <h1>${esc(subjectOf(subject).label)}</h1><div class="topic-plan">${[...groups].map(([name, {lessons, homework}]) => {
      const files = lessons.filter(c => c.materials.length);
      return `<details class="topic-detail"><summary data-track="topics.group_toggle">${esc(name || "Other lessons")}</summary>
        ${lessons.length ? "<h3>Lessons</h3>" + lessons.map(c => link(c, "lesson")).join("") : ""}
        ${files.length ? "<h3>Materials</h3>" + files.map(c => fileList(c, c.materials)).join("") : ""}
        ${homework.length ? "<h3>Homework</h3>" + homework.map(c => link(c, "homework")).join("") : ""}
        ${!lessons.length && !homework.length ? emptyState({ title: "No published work yet", compact: true }) : ""}</details>`;
    }).join("") || emptyState({ title: "No topics yet", compact: true })}</div>`;
}
