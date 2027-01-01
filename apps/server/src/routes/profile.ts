// Workstream A: /api/me, onboarding, profile settings and the home dashboard.
import { AREA_COURSE_IDS, COMPANIONS, DEFAULT_COMPANION_ID, TIERS, type InterestTopic, type HomeSummary, type Me, type OnboardingInput, type ProfileBadges, type ProfilePatch, type QuestClaimResult, MASTERY, effectiveSchoolYear, isTutorStyle, levelOf, skinCatalog, skinRuleText } from '@app/shared';
import { type AnyColumn, and, desc, eq, gte, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { flag } from '../flags';
import { christmasSkinEnabled } from './catalog';
import { Hono } from 'hono';
import { VERTILE_ACCOUNT_EMAILS_URL } from '../auth';
import { type AppEnv, badRequest, isUniqueViolation, jsonBody, optString, userId } from '../context';
import { db } from '../db';
import { contactEmail } from '../lib/account';
import { AU_STATE_NAMES, searchSchools } from '../lib/school-search';
import { companionPersona, grantCompanion } from '../lib/companions';
import { INTEREST_TOPICS, SCHOOL_YEARS, pickInterests, pickSeniorSubjects } from '../lib/interests';
import { addDays, dayIn } from '../lib/ids';
import { claimQuest, earnedSkinDays, ensureProfile, getProfile, profileView, questViews } from '../lib/progress';
import { recommendConcepts } from '../lib/recommend/concepts';
import { arenaMatchPlayers, arenaMatches, courses, schoolDirectory, lessonProgress, lessons, masteryEvents, profiles, conceptMastery, concepts, studyDays, user } from '../schema';

export const profile = new Hono<AppEnv>();

profile.get('/me', async (c) => {
  const { orgId, ...m } = c.get('member');
  const p = await ensureProfile(m.user.id, m.user.email);
  // A linked identity may have intentionally released its last verified address. In that state email is null;
  // never expose the stale better-auth primary (or the internal no-email placeholder) as a current contact.
  const userView = { ...m.user, email: await contactEmail(m.user.id, m.user.email) };
  const [persona, floatingCompanion, christmasSkin, skinDays] = await Promise.all([
    companionPersona(m.user.id), flag('play.floating-companion', false), christmasSkinEnabled(), earnedSkinDays(p),
  ]);
  return c.json<Me>({ ...m, user: userView, accountEmailsUrl: VERTILE_ACCOUNT_EMAILS_URL, profile: profileView(p, persona.name, christmasSkin, skinDays), flags: { floatingCompanion, christmasSkin } });
});

profile.get('/profile/badges', async (c) => {
  const uid = userId(c);
  // A lesson has one progress row. Practice can finish early, and Arena settles even an all-timeout forfeit.
  const activities = await db.execute<{ courseId: string; total: number }>(sql`
    select course_id as "courseId", count(*)::int as total
    from (
      select l.course_id from lesson_progress p join lessons l on l.id = p.lesson_id
      where p.user_id = ${uid} and p.completed_at is not null
      union all
      select s.course_id from practice_sessions s
      where s.user_id = ${uid} and s.completed_at is not null
        and (select count(*) from attempts a where a.session_id = s.id) = jsonb_array_length(s.question_ids)
      union all
      select m.course_id from arena_match_players p join arena_matches m on m.id = p.match_id
      where p.user_id = ${uid} and not p.ghost and p.result is not null and m.status = 'finished'
        and exists (select 1 from jsonb_array_elements(p.answers) a where a->>'choice' is not null)
    ) completed group by course_id
  `);
  // Silver grants the badge. Its mount shows the highest tier reached across all subjects that season.
  const seasons = await db.execute<{ number: number; peaks: (string | null)[] }>(sql`
    select s.number, array_agg(a.peak_tier) as peaks from season_rewards r
    join seasons s on s.id = r.season_id
    join arena_ratings a on a.user_id = r.user_id and a.season_id = r.season_id
    where r.user_id = ${uid} and r.tier = 'Silver' group by s.number order by s.number desc
  `);
  return c.json<ProfileBadges>({
    activities: Object.fromEntries(activities.map((r) => [r.courseId, r.total])),
    seasons: seasons.map(({ number, peaks }) => ({ number, tier: TIERS.findLast((tier) => peaks.includes(tier)) ?? 'Silver' })),
  });
});

profile.get('/onboarding/topics', (c) => c.json<InterestTopic[]>(INTEREST_TOPICS));

profile.get('/onboarding/schools', async (c) => {
  const input = (c.req.query('q') ?? '').trim();
  if (input.length < 3 || input.length > 160) return c.json([]);
  // Location only affects search order. The chosen school determines the learner's state.
  const deviceState = c.req.query('state');
  const ipState = c.req.header('x-vercel-ip-country') === 'AU' ? c.req.header('x-vercel-ip-country-region') : undefined;
  const state = deviceState && AU_STATES.includes(deviceState) ? deviceState : ipState;
  const region = Object.keys(AU_STATE_NAMES).find((name) => AU_STATE_NAMES[name] === state);
  return c.json(await searchSchools(input, region));
});

profile.post('/onboarding', async (c) => {
  const id = userId(c);
  const body = await jsonBody<OnboardingInput>(c);
  let schoolName = optString(body.schoolName, 'School')?.trim();
  if (!schoolName || schoolName.length > 180) throw badRequest('Enter your school name');
  if (!SCHOOL_YEARS.includes(body.schoolYear!)) throw badRequest('Choose your year');
  const picked = pickInterests(body.interestAreas, body.interestTopicIds);
  if ('error' in picked) throw badRequest(picked.error);
  // Undefined keeps the saved state (a typed-in school); a directory school decides it, null outside Australia.
  let state: string | null | undefined;
  if (body.schoolDirectoryId != null) {
    if (!Number.isSafeInteger(body.schoolDirectoryId)) throw badRequest('Unknown school');
    const [school] = await db.select().from(schoolDirectory).where(eq(schoolDirectory.id, body.schoolDirectoryId));
    if (!school) throw badRequest('Unknown school');
    schoolName = school.name;
    // The state leaderboard: an Australian school's state, from the directory.
    state = school.country === 'AU' ? AU_STATE_NAMES[school.region] : null;
  }
  const [current] = await db.select({ state: profiles.state, interestAreas: profiles.interestAreas, interestTopicIds: profiles.interestTopicIds, seniorSubjectIds: profiles.seniorSubjectIds, equippedCompanionId: profiles.equippedCompanionId }).from(profiles).where(eq(profiles.userId, id));
  // Not sent: keep the saved ones the (new) state and year still offer, as PATCH /profile does.
  const inState = state === undefined ? (current?.state ?? null) : state;
  const kept = (current?.seniorSubjectIds ?? []).filter((x) => Array.isArray(pickSeniorSubjects([x], inState, body.schoolYear!)));
  // A school outside Australia has no senior system: its subjects drop instead of failing the form.
  const senior = pickSeniorSubjects(state === null ? [] : (body.seniorSubjectIds ?? kept), inState, body.schoolYear!);
  if ('error' in senior) throw badRequest(senior.error);
  await grantCompanion(id, DEFAULT_COMPANION_ID);
  await db.update(profiles).set({
    schoolName, schoolDirectoryId: body.schoolDirectoryId ?? null, schoolYear: body.schoolYear,
    interestAreas: body.interestAreas === undefined ? (current?.interestAreas ?? []) : picked.areas,
    interestTopicIds: body.interestTopicIds === undefined ? (current?.interestTopicIds ?? []) : picked.topicIds,
    seniorSubjectIds: senior,
    // Settings re-submits this form to change the school: keep the companion the learner carries.
    courseIds: AREA_COURSE_IDS, equippedCompanionId: current?.equippedCompanionId ?? DEFAULT_COMPANION_ID,
    ...(state !== undefined ? { state } : {}),
    ...(typeof body.timeZone === 'string' && isZone(body.timeZone) ? { timeZone: body.timeZone } : {}),
    onboardedAt: new Date(),
  }).where(eq(profiles.userId, id));
  return c.json({ ok: true });
});

const isZone = (z: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: z });
    return true;
  } catch {
    return false;
  }
};

const AU_STATES = Object.values(AU_STATE_NAMES);

profile.patch('/profile', async (c) => {
  const id = userId(c);
  const b = await jsonBody<ProfilePatch>(c);
  for (const f of ['theme', 'handle', 'state', 'timeZone', 'name'] as const) optString(b[f], f);
  const set: Partial<typeof profiles.$inferInsert> = {};
  const christmasSkin = await christmasSkinEnabled();
  if (b.skin !== undefined) {
    const release = skinCatalog(christmasSkin).releases.find((s) => s.id === b.skin);
    if (b.skin !== 'classic' && !release) throw badRequest('Unknown skin');
    if (release) {
      const p = await getProfile(id);
      // A learner already wearing the skin keeps it.
      if (p.skin !== release.id && (await earnedSkinDays(p))[release.id] < release.rule.days) {
        throw badRequest(`To unlock ${release.name}: ${skinRuleText(release.rule)}`);
      }
    }
    set.skin = b.skin;
  }
  if (b.theme !== undefined) {
    if (!['dark', 'light', 'system'].includes(b.theme)) throw badRequest('Unknown theme');
    set.theme = b.theme;
  }
  if (b.handle !== undefined) {
    const h = b.handle.trim().toLowerCase();
    if (!/^[a-z0-9_]{2,20}$/.test(h)) throw badRequest('Handles are 2–20 letters, numbers or _');
    set.handle = h;
  }
  if (b.state !== undefined) {
    if (!AU_STATES.includes(b.state)) throw badRequest('Unknown state');
    set.state = b.state;
  }
  if (b.seniorSubjectIds !== undefined || b.state !== undefined) {
    // Senior subjects belong to the state's system: a new state drops the ones it does not offer.
    const [cur] = await db
      .select({ state: profiles.state, schoolYear: profiles.schoolYear, onboardedAt: profiles.onboardedAt, timeZone: profiles.timeZone, seniorSubjectIds: profiles.seniorSubjectIds })
      .from(profiles)
      .where(eq(profiles.userId, id));
    const state = set.state ?? cur?.state ?? null;
    const year = cur ? effectiveSchoolYear(cur.schoolYear, cur.onboardedAt, new Date(), cur.timeZone) : null;
    const ids = b.seniorSubjectIds ?? (cur?.seniorSubjectIds ?? []).filter((x) => Array.isArray(pickSeniorSubjects([x], state, year)));
    const senior = pickSeniorSubjects(ids, state, year);
    if ('error' in senior) throw badRequest(senior.error);
    set.seniorSubjectIds = senior;
  }
  if (b.timeZone !== undefined) {
    if (!isZone(b.timeZone)) throw badRequest('Unknown time zone');
    set.timeZone = b.timeZone;
  }
  if (b.tutorStyle !== undefined) {
    if (!isTutorStyle(b.tutorStyle)) throw badRequest('Unknown tutor style');
    set.tutorStyle = b.tutorStyle;
  }
  if (b.name !== undefined) {
    const name = b.name.trim();
    if (!name || name.length > 40) throw badRequest('Names are 1–40 characters');
    await db.update(user).set({ name }).where(eq(user.id, id));
  }
  if (Object.keys(set).length) {
    try {
      await db.update(profiles).set(set).where(eq(profiles.userId, id));
    } catch (e) {
      if (isUniqueViolation(e)) throw badRequest('That handle is taken');
      throw e;
    }
  }
  const [p] = await db.select().from(profiles).where(eq(profiles.userId, id));
  return c.json(profileView(p, (await companionPersona(id)).name, christmasSkin, await earnedSkinDays(p)));
});

profile.post('/quests/:key/claim', async (c) => {
  const id = userId(c);
  const r = await claimQuest(id, c.req.param('key'));
  if ('error' in r) throw badRequest(r.error!);
  const p = await getProfile(id);
  return c.json<QuestClaimResult>({ xp: r.xp, level: levelOf(p?.xp ?? 0) });
});

profile.get('/home', async (c) => {
  const m = c.get('member');
  const p = await ensureProfile(m.user.id, m.user.email);
  const view = profileView(p);
  const today = dayIn(p.timeZone);
  const weekStart = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7)); // Monday

  const enrolled = p.courseIds.length ? await db.select().from(courses).where(inArray(courses.id, p.courseIds)) : [];
  const mastery = p.courseIds.length
    ? await db
        .select({ conceptId: concepts.id, name: concepts.name, courseId: concepts.courseId, score: conceptMastery.score })
        .from(conceptMastery)
        .innerJoin(concepts, eq(concepts.id, conceptMastery.conceptId))
        .where(and(eq(conceptMastery.userId, p.userId), inArray(concepts.courseId, p.courseIds)))
    : [];
  const areaOf = (courseId: string) => enrolled.find((x) => x.id === courseId)?.area ?? 'maths';
  const weak = [...mastery].filter((w) => w.score < MASTERY.MASTERED).sort((a, b) => a.score - b.score).slice(0, 3).map((w) => ({ ...w, area: areaOf(w.courseId) }));

  // Next step: the lesson of the best recommended concept (lib/recommend/concepts.ts) that has one, with the
  // recommendation's reason. Within a concept, an unfinished lesson comes before a finished one (Re-learn). A learner
  // with no such concept gets their first course's first open lesson.
  let next: HomeSummary['next'] = null;
  const ranked = await recommendConcepts(p.userId, p.courseIds.filter((id) => enrolled.some((x) => x.id === id)));
  const conceptLessons = ranked.length
    ? await db
        .select({ id: lessons.id, conceptId: lessons.conceptId, courseId: lessons.courseId, title: lessons.title, minutes: lessons.minutes, xp: lessons.xp, done: lessonProgress.completedAt })
        .from(lessons)
        .leftJoin(lessonProgress, and(eq(lessonProgress.lessonId, lessons.id), eq(lessonProgress.userId, p.userId)))
        .where(inArray(lessons.courseId, p.courseIds))
        .orderBy(lessons.sortOrder)
    : [];
  for (const r of ranked) {
    const options = conceptLessons.filter((l) => l.conceptId === r.conceptId);
    const l = options.find((x) => !x.done) ?? options[0];
    const course = l && enrolled.find((x) => x.id === l.courseId);
    if (!l || !course) continue;
    next = { lessonId: l.id, conceptId: r.conceptId, title: l.title, courseName: course.name, area: course.area, minutes: l.minutes, xp: l.xp, reason: r.text, repair: r.reason === 'due' || r.reason === 'recent-errors' || r.reason === 'tutor-marks' };
    break;
  }
  if (!next && enrolled.length) {
    const ordered = p.courseIds.map((id) => enrolled.find((x) => x.id === id)).filter((x) => !!x);
    for (const course of ordered) {
      const [l] = await db
        .select({ id: lessons.id, conceptId: lessons.conceptId, title: lessons.title, minutes: lessons.minutes, xp: lessons.xp })
        .from(lessons)
        .leftJoin(lessonProgress, and(eq(lessonProgress.lessonId, lessons.id), eq(lessonProgress.userId, p.userId)))
        .where(and(eq(lessons.courseId, course.id), isNull(lessonProgress.completedAt)))
        .orderBy(lessons.sortOrder)
        .limit(1);
      if (l) {
        next = { lessonId: l.id, conceptId: l.conceptId, title: l.title, courseName: course.name, area: course.area, minutes: l.minutes, xp: l.xp, reason: `Start here: the first lesson on your ${course.name} map.`, repair: false };
        break;
      }
    }
  }

  const [cont] = await db
    .select({ id: lessons.id, title: lessons.title, minutes: lessons.minutes, percent: lessonProgress.percent })
    .from(lessonProgress)
    .innerJoin(lessons, eq(lessons.id, lessonProgress.lessonId))
    .where(and(eq(lessonProgress.userId, p.userId), isNull(lessonProgress.completedAt)))
    .orderBy(desc(lessonProgress.updatedAt))
    .limit(1);

  const days = await db.select().from(studyDays).where(and(eq(studyDays.userId, p.userId), gte(studyDays.day, weekStart)));
  // Timestamps are stored in UTC; compare them as days in the learner's zone.
  const localDay = (col: AnyColumn) => sql`((${col} at time zone 'UTC') at time zone ${p.timeZone})::date`;
  const rose = await db
    .select({ conceptId: masteryEvents.conceptId })
    .from(masteryEvents)
    .where(and(eq(masteryEvents.userId, p.userId), sql`${localDay(masteryEvents.createdAt)} >= ${weekStart}`))
    .groupBy(masteryEvents.conceptId)
    .having(sql`sum(${masteryEvents.delta}) > 0`);
  const results = await db
    .select({ result: arenaMatchPlayers.result })
    .from(arenaMatchPlayers)
    .innerJoin(arenaMatches, eq(arenaMatches.id, arenaMatchPlayers.matchId))
    .where(and(eq(arenaMatchPlayers.userId, p.userId), eq(arenaMatches.status, 'finished'), isNotNull(arenaMatchPlayers.result), sql`${localDay(arenaMatches.finishedAt)} >= ${weekStart}`));
  const comp = COMPANIONS.find((x) => x.id === p.equippedCompanionId);
  const courseScore = (courseId: string) => {
    const xs = mastery.filter((x) => x.courseId === courseId).map((x) => x.score);
    return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
  };

  return c.json<HomeSummary>({
    name: m.user.name.split(' ')[0],
    courseLabel: view.courseLabel,
    streakDays: view.streakDays,
    level: levelOf(p.xp),
    repBalance: p.repBalance,
    next,
    continue: cont ? { lessonId: cont.id, title: cont.title, percent: cont.percent, minutesLeft: Math.max(1, Math.round((cont.minutes * (100 - cont.percent)) / 100)) } : null,
    weak,
    courses: p.courseIds.map((id) => {
      const x = enrolled.find((e) => e.id === id);
      return { courseId: id, name: x?.name ?? id, area: x?.area ?? 'maths', score: x ? courseScore(id) : null, available: !!x };
    }),
    week: {
      minutes: days.reduce((a, d) => a + d.minutes, 0),
      questions: days.reduce((a, d) => a + d.questions, 0),
      conceptsUp: rose.length,
      arenaWins: results.filter((r) => r.result === 'win').length,
      arenaLosses: results.filter((r) => r.result === 'loss').length,
      days: Array.from({ length: 7 }, (_, i) => {
        const day = addDays(weekStart, i);
        return { day, minutes: days.find((d) => d.day === day)?.minutes ?? 0 };
      }),
    },
    quests: await questViews(p.userId, today),
    companion: comp ? { id: comp.id, name: comp.name, perk: comp.learnPerk } : null,
  });
});
