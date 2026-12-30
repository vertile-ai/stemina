import { database, insertAccount } from "./database.mjs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import {
  DEFAULT_SACE_ROOT,
  DEFAULT_STUDENT_FOLDER,
  libraryResponse,
} from "./library.mjs";

const args = new Map();
for (let i = 2; i < process.argv.length; i += 1) {
  const arg = process.argv[i];
  if (arg === "--apply") args.set("apply", true);
  else if (arg === "--include-restricted") args.set("includeRestricted", true);
  else if (
    arg.startsWith("--") &&
    process.argv[i + 1] &&
    !process.argv[i + 1].startsWith("--")
  )
    args.set(arg.slice(2), process.argv[++i]);
  else if (arg.startsWith("--")) args.set(arg.slice(2), true);
}

const saceRoot = resolve(
  String(args.get("sace-root") ?? process.env.SACE_ROOT ?? DEFAULT_SACE_ROOT),
);
const studentFolder = String(
  args.get("student-folder") ??
    process.env.CLASSES_STUDENT_FOLDER ??
    DEFAULT_STUDENT_FOLDER,
);
const studentId = String(
  args.get("student-id") ??
    process.env.CLASSES_STUDENT_ID ??
    studentFolder.toLowerCase(),
);
const teacherId = String(
  args.get("teacher") ?? process.env.CLASSES_TEACHER_ID ?? "tutor",
);
const parentId = args.get("parent-id")
  ? String(args.get("parent-id"))
  : process.env.CLASSES_PARENT_ID
    ? String(process.env.CLASSES_PARENT_ID)
    : null;
const dataDir = resolve(
  String(
    args.get("data") ??
      process.env.CLASSES_DATA ??
      join(homedir(), ".local/share/stemina-classes"),
  ),
);
const rosterFile = join(dataDir, "roster.json");

const LEGACY_AUTO_NOTE =
  "Imported from SACE. Select individual materials before publishing this class.";

if (!existsSync(resolve(saceRoot, studentFolder)))
  throw new Error(
    `SACE student folder not found: ${resolve(saceRoot, studentFolder)}`,
  );
if (
  studentFolder.toLowerCase() === "aaron" &&
  ["alex", "sam"].includes(studentId)
)
  throw new Error(
    "Aaron imports require an Aaron-specific student ID, not the sample Alex or Sam ID.",
  );
if (parentId && !/^[a-z0-9][a-z0-9_-]{1,80}$/i.test(parentId))
  throw new Error("Parent ID must be a simple local account identifier.");

function ensureRoster(roster) {
  let changed = false;
  let learner = roster.find((person) => person.id === studentId);
  if (!learner) {
    learner = {
      id: studentId,
      name: studentFolder,
      role: "student",
      students: [studentId],
      saceFolder: studentFolder,
      key: randomBytes(32).toString("hex"),
    };
    roster.push(learner);
    changed = true;
  } else if (learner.role !== "student")
    throw new Error(
      `Roster ID ${studentId} is already assigned to role ${learner.role}.`,
    );
  if (learner.saceFolder && learner.saceFolder !== studentFolder)
    throw new Error("This learner is already linked to a different SACE folder.");
  if (!learner.saceFolder) {
    learner.saceFolder = studentFolder;
    changed = true;
  }
  const teacher = roster.find(
    (person) => person.id === teacherId && person.role === "teacher",
  );
  if (!teacher)
    throw new Error(`Teacher ${teacherId} is not present in ${rosterFile}.`);
  if (!teacher.students.includes(studentId)) {
    teacher.students.push(studentId);
    changed = true;
  }
  let guardian = null;
  if (parentId) {
    const existingGuardian = roster.find((person) => person.id === parentId);
    if (existingGuardian) {
      if (existingGuardian.role !== "parent")
        throw new Error(
          `Parent ID ${parentId} already belongs to role ${existingGuardian.role}; refusing to rebind it.`,
        );
      const linkedStudents = Array.isArray(existingGuardian.students)
        ? existingGuardian.students
        : [];
      if (linkedStudents.length !== 1 || linkedStudents[0] !== studentId)
        throw new Error(
          `Guardian ${parentId} is already bound to another learner; refusing to rebind it.`,
        );
      if (
        typeof existingGuardian.key !== "string" ||
        existingGuardian.key.length < 16
      )
        throw new Error(`Guardian ${parentId} has no usable local key.`);
      guardian = existingGuardian;
    } else {
      const displayName = `${learner.name}'s guardian`;
      guardian = {
        id: parentId,
        name: displayName,
        displayName,
        role: "parent",
        students: [studentId],
        key: randomBytes(32).toString("hex"),
      };
      roster.push(guardian);
      changed = true;
    }
  }

  return { roster, learner, guardian, changed };
}

function materialFrom(file) {
  return {
    id: file.id,
    name: file.name,
    caption: `${file.relativePath} · ${file.size.toLocaleString()} bytes`,
    type: file.mime,
    source: file.path,
    staffOnly: true,
    reviewReason: file.reason,
    shareable: file.shareable,
    saceImported: true,
    modifiedAt: file.modifiedAt,
  };
}

function mergeClass(existing, incoming) {
  if (!existing) return incoming;
  // Older dry imports copied the README lead into an auto-generated note.
  // Replace only that exact importer-owned suffix; an edited class note is
  // left untouched so a rerun cannot overwrite tutor/student work.
  if (
    existing.saceImported &&
    typeof existing.notes === "string" &&
    existing.notes.trimEnd().endsWith(LEGACY_AUTO_NOTE)
  )
    existing.notes = incoming.notes;
  existing.materials = existing.materials ?? [];
  const byId = new Map(
    (existing.materials ?? []).map((material) => [material.id, material]),
  );
  for (const material of incoming.materials) {
    const current = byId.get(material.id);
    if (!current) {
      existing.materials.push(material);
      continue;
    }
    // Refresh importer metadata only; never replace a tutor's caption,
    // visibility decision or any student-submitted record.
    if (current.saceImported !== false) {
      current.reviewReason = material.reviewReason;
      current.shareable = material.shareable;
    }
  }
  existing.materials = existing.materials ?? incoming.materials;
  existing.studentFolder = existing.studentFolder ?? incoming.studentFolder;
  existing.subject = existing.subject ?? incoming.subject;
  existing.saceImported = true;
  existing.importedAt = incoming.importedAt;
  return existing;
}

export async function importSace({ apply = Boolean(args.get("apply")) } = {}) {
  const indexed = libraryResponse({
    saceRoot,
    studentFolder,
    // Historical imports are tutor-review work queues. Each material remains
    // staffOnly until a tutor explicitly selects it for publication.
    includeRestricted: true,
  });
  if (!indexed.classes.length)
    return {
      ...indexed,
      imported: 0,
      created: 0,
      updated: 0,
      rosterChanged: false,
    };
  if (!apply)
    return {
      ...indexed,
      imported: indexed.classes.length,
      created: indexed.classes.length,
      updated: 0,
      rosterChanged: false,
      dryRun: true,
    };
  const db = database(dataDir);
  const keys = JSON.parse(readFileSync(rosterFile, "utf8"));
  let created = 0;
  let updated = 0;
  try {
    const result = await db.begin(async sql => {
      const profiles = (await sql`select profile from classes_accounts for update`).map(row => row.profile);
      const roster = profiles.map(profile => ({ ...structuredClone(profile), key: keys.find(k => k.id === profile.id)?.key }));
      const rosterState = ensureRoster(roster);
      for (const { key, ...profile } of roster) {
        const previous = profiles.find(person => person.id === profile.id);
        if (!previous) {
          await insertAccount(sql, { ...profile, key });
          keys.push({ id: profile.id, name: profile.name, role: profile.role, key });
        } else if (JSON.stringify(previous) !== JSON.stringify(profile)) {
          await sql`update classes_accounts set profile = ${sql.json(profile)} where id = ${profile.id}`;
        }
      }
      const imported = [];
      for (const lesson of indexed.classes) {
        const id = `sace-${studentId}-${lesson.subject}-${lesson.date}`;
        const [row] = await sql`select record from classes_records where id = ${id} for update`;
        const existing = row?.record;
        const incoming = {
          id,
          teacher: teacherId,
          student: studentId,
          studentFolder,
          subject: lesson.subject,
          title: lesson.title,
          date: lesson.date,
          notes:
            "Imported from the local SACE class folder. Select materials and add the tutor's class notes before publishing.",
          next: "",
          questions: [],
          status: "Class notes",
          publication: "draft",
          materials: lesson.files.map(materialFrom),
          paper: [],
          answers: [],
          review: null,
          saceImported: true,
          importedAt: new Date().toISOString(),
        };
        const record = mergeClass(existing, incoming);
        await sql`insert into classes_records values (${id}, ${sql.json(record)}) on conflict (id) do update set record = excluded.record`;
        if (existing) updated += 1;
        else created += 1;
        imported.push(record);
      }
      return {
        student: studentFolder,
        classes: imported,
        files: imported.flatMap((lesson) => lesson.materials),
        imported: imported.length,
        created,
        updated,
        rosterChanged: rosterState.changed,
        guardian: rosterState.guardian
          ? {
              id: rosterState.guardian.id,
              name: rosterState.guardian.name,
              role: rosterState.guardian.role,
              student: rosterState.guardian.students[0],
            }
          : null,
        dryRun: false,
      };
    });
    if (result.rosterChanged) writeFileSync(rosterFile, JSON.stringify(keys, null, 2), { mode: 0o600 });
    return result;
  } finally {
    await db.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = await importSace();
  console.log(
    JSON.stringify(
      {
        mode: result.dryRun ? "dry-run" : "applied",
        student: result.student ?? studentFolder,
        classes: result.imported,
        created: result.created,
        updated: result.updated,
        files: result.files?.length ?? 0,
        rosterChanged: result.rosterChanged,
        guardian: result.guardian ?? null,
        dataDir,
      },
      null,
      2,
    ),
  );
  if (result.dryRun)
    console.log(
      "No database or roster changes made. Re-run with --apply to write the import.",
    );
}
