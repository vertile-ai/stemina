// The subject catalogue. A new subject is one line here (and its icon in classes-web ui.js).
export const SUBJECTS = [
  { key: "math", label: "Math" },
  { key: "chemistry", label: "Chemistry" },
  { key: "biology", label: "Biology" },
  { key: "physics", label: "Physics" },
  { key: "gamsat", label: "GAMSAT" },
];
export const isSubject = (key) => SUBJECTS.some((s) => s.key === key);
