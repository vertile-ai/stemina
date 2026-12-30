import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { extname, join, relative, resolve, sep } from "node:path";

/**
 * Local SACE material index used by the Classes tutor workspace.
 *
 * A class folder is not a publication boundary by itself. The tutor review
 * index includes supported teaching files (including answer keys and teacher
 * guides), but publication candidates stay conservative. Private, secret,
 * tool and raw-capture material is never indexed. The original file remains
 * in SACE.
 */

export const DEFAULT_SACE_ROOT = resolve(import.meta.dirname, "../../../SACE");
export const DEFAULT_STUDENT_FOLDER = "Aaron";

/** Roster entries may carry this explicit folder mapping. Never infer a folder from an email address. */
export function studentFolderForRoster(person) {
  if (!person || typeof person !== "object")
    throw new Error("A roster entry is required.");
  const folder = person.saceFolder ?? person.id;
  if (
    typeof folder !== "string" ||
    !folder ||
    folder.includes("/") ||
    folder.includes("\\")
  )
    throw new Error("Roster SACE folder must be a simple folder name.");
  return folder;
}

export const MIME_TYPES = Object.freeze({
  ".md": "text/markdown",
  ".markdown": "text/markdown",
  ".txt": "text/plain",
  ".csv": "text/csv",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
});

const SUBJECTS = ["biology", "chemistry", "math", "physics"];
const BLOCKED_SEGMENTS = new Set([
  ".sync",
  "private",
  "secret",
  "secrets",
  "ledger",
  "ledgers",
  "tools",
  "scripts",
  "node_modules",
  ".git",
  "raw",
  "raw-video-extract",
  "transcripts",
]);
const SAFE_ASSET_SEGMENTS = new Set([
  "assets/generated",
  "assets/source/online",
  "assets/source/openstax",
  "assets/source/youtube-cellular-respiration",
  "attachments/pdf",
]);
const TEACHER_NAME =
  /(?:^|[-_ ])(?:answer|answers|solution|solutions|worked|marking|feedback|reviewed|teacher|private|ledger|transcript|keyframe|source)(?:[-_ .]|$)/i;
const UNSAFE_NAME =
  /(?:^|[-_ ])(?:password|secret|token|credential|private|ledger)(?:[-_ .]|$)/i;
const DATE_DIR = /^\d{4}-\d{2}-\d{2}(?:-[a-z0-9][a-z0-9-]*)?$/i;

function normalizePath(value) {
  return value.split(sep).join("/");
}

function mimeFor(file) {
  return MIME_TYPES[extname(file).toLowerCase()] ?? null;
}

function stableId(path) {
  return `sace-${createHash("sha256").update(path).digest("hex").slice(0, 20)}`;
}

function fileIsInside(root, file) {
  const rel = relative(root, file);
  return (
    rel &&
    rel !== ".." &&
    !rel.startsWith(`..${sep}`) &&
    !rel.split(sep).includes(".")
  );
}

function isAllowedClassFile(root, file) {
  const rel = normalizePath(relative(root, file));
  const parts = rel.split("/");
  const name = parts.at(-1) ?? "";
  const ext = extname(name).toLowerCase();
  const mime = mimeFor(name);
  if (!mime)
    return {
      shareable: false,
      reviewable: false,
      reason: "unsupported-or-tool",
    };
  if (UNSAFE_NAME.test(name))
    return {
      shareable: false,
      reviewable: false,
      reason: "private-or-secret",
    };
  if (parts.some((part) => BLOCKED_SEGMENTS.has(part.toLowerCase())))
    return {
      shareable: false,
      reviewable: false,
      reason: "private-or-raw-source",
    };
  const teacherMaterial = TEACHER_NAME.test(name);
  const assetPath = parts.slice(0, -1).join("/");
  const isRootFile = parts.length === 1;
  const isSafeAsset = SAFE_ASSET_SEGMENTS.has(assetPath);
  // Answer keys and teacher guides stay in the tutor review queue even when
  // they sit beside README.md at the class root.
  const shareable = !teacherMaterial && (isRootFile || isSafeAsset);
  if (ext === ".svg")
    return {
      shareable,
      reviewable: true,
      reason: teacherMaterial
        ? "teacher-or-answer-material"
        : shareable
          ? "learner-figure"
          : "teacher-review-material",
    };
  return {
    shareable,
    reviewable: true,
    reason: teacherMaterial
      ? "teacher-or-answer-material"
      : shareable
        ? "learner-material"
        : "teacher-review-material",
  };
}

function firstHeading(file) {
  try {
    const entry = lstatSync(file);
    if (entry.isSymbolicLink() || !entry.isFile()) return null;
    const text = readFileSync(file, "utf8");
    const heading = text.match(/^#\s+(.+)$/m)?.[1]?.trim();
    return heading && heading.length <= 180 ? heading : null;
  } catch {
    return null;
  }
}

function walkFiles(root) {
  if (!existsSync(root)) return [];
  const output = [];
  for (const entry of readdirSync(root, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    if (entry.name.startsWith(".")) continue;
    const file = join(root, entry.name);
    if (entry.isDirectory()) output.push(...walkFiles(file));
    else if (entry.isFile()) output.push(file);
  }
  return output;
}

function makeFile({ saceRoot, classRoot, file, classification }) {
  const path = normalizePath(relative(saceRoot, file));
  const rel = normalizePath(relative(classRoot, file));
  const stat = statSync(file);
  return {
    id: stableId(path),
    path,
    name: file.split(sep).at(-1),
    relativePath: rel,
    mime: mimeFor(file),
    size: stat.size,
    modifiedAt: stat.mtime.toISOString(),
    shareable: classification.shareable,
    reason: classification.reason,
  };
}

/**
 * Scan one student's dated class folders. `includeRestricted` is tutor-only
 * and includes supported teacher-review files. It does not publish those
 * files or make them safe for learners.
 */
export function scanLibrary({
  saceRoot = DEFAULT_SACE_ROOT,
  studentFolder = DEFAULT_STUDENT_FOLDER,
  includeRestricted = false,
} = {}) {
  const root = realpathSync(resolve(saceRoot));
  const studentEntry = resolve(root, studentFolder);
  if (lstatSync(studentEntry).isSymbolicLink())
    throw new Error("Student folder cannot be a symlink.");
  const studentRoot = realpathSync(studentEntry);
  if (!fileIsInside(root, studentRoot))
    throw new Error("Student folder must be inside SACE_ROOT.");
  const classes = [];
  for (const subject of SUBJECTS) {
    const subjectRoot = join(studentRoot, subject);
    if (existsSync(subjectRoot) && lstatSync(subjectRoot).isSymbolicLink())
      throw new Error(`Subject folder cannot be a symlink: ${subject}`);
    const classesRoot = join(subjectRoot, "classes");
    if (!existsSync(classesRoot)) continue;
    if (lstatSync(classesRoot).isSymbolicLink())
      throw new Error(`Classes folder cannot be a symlink: ${subject}`);
    if (!fileIsInside(studentRoot, realpathSync(classesRoot)))
      throw new Error(`Classes folder is outside SACE_ROOT: ${subject}`);
    for (const date of readdirSync(classesRoot).sort()) {
      if (!DATE_DIR.test(date)) continue;
      const classRoot = join(classesRoot, date);
      if (
        !lstatSync(classRoot).isDirectory() ||
        realpathSync(classRoot) !== classRoot
      )
        continue;
      const files = [];
      for (const file of walkFiles(classRoot)) {
        if (!fileIsInside(root, realpathSync(file))) continue;
        const classification = isAllowedClassFile(classRoot, file);
        if (
          classification.shareable ||
          (includeRestricted && classification.reviewable)
        )
          files.push(
            makeFile({ saceRoot: root, classRoot, file, classification }),
          );
      }
      files.sort((a, b) => a.path.localeCompare(b.path));
      const readme = join(classRoot, "README.md");
      const handbook = join(classRoot, "handbook.md");
      classes.push({
        key: normalizePath(relative(root, classRoot)),
        studentFolder,
        subject,
        date,
        title:
          firstHeading(readme) ??
          firstHeading(handbook) ??
          `${subject} class · ${date}`,
        files,
      });
    }
  }
  classes.sort((a, b) =>
    `${b.date}/${b.subject}`.localeCompare(`${a.date}/${a.subject}`),
  );
  return classes;
}

/** Shape for GET /api/library?student=... . */
export function libraryResponse(options = {}) {
  const classes = scanLibrary(options);
  return {
    student: options.studentFolder ?? DEFAULT_STUDENT_FOLDER,
    classes,
    files: classes.flatMap((lesson) =>
      lesson.files.map((file) => ({
        ...file,
        classKey: lesson.key,
        subject: lesson.subject,
        date: lesson.date,
      })),
    ),
  };
}

export function resolveLibraryFile({ saceRoot = DEFAULT_SACE_ROOT, path }) {
  if (
    typeof path !== "string" ||
    !path ||
    path.startsWith("/") ||
    path.includes("\\")
  )
    throw new Error("Use a relative SACE path.");
  const root = realpathSync(resolve(saceRoot));
  const file = realpathSync(resolve(root, path));
  if (!fileIsInside(root, file) || !statSync(file).isFile())
    throw new Error("File unavailable.");
  return file;
}

export function readMarkdown({ saceRoot = DEFAULT_SACE_ROOT, path }) {
  const file = resolveLibraryFile({ saceRoot, path });
  if (mimeFor(file) !== "text/markdown")
    throw new Error("Markdown file required.");
  return readFileSync(file, "utf8");
}

export function classificationFor({ saceRoot = DEFAULT_SACE_ROOT, path }) {
  const file = resolveLibraryFile({ saceRoot, path });
  const root = realpathSync(resolve(saceRoot));
  const marker = path.indexOf("/classes/");
  if (marker < 0) throw new Error("A class file path is required.");
  const classKey =
    path.slice(0, marker + "/classes/".length) +
    path.slice(marker + "/classes/".length).split("/")[0];
  const classRoot = resolve(root, classKey);
  return isAllowedClassFile(classRoot, file);
}
