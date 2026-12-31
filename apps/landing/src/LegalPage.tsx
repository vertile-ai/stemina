import { useEffect, type ReactNode } from 'react';
import { SiteFooter } from './SiteFooter';
import { SteminaLogo } from './Logo';
import { SkinPicker } from './Skins';

const contact = <a href="mailto:hello@stemina.com.au">hello@stemina.com.au</a>;
type Section = [string, ReactNode];

const terms: Section[] = [
  [
    'Using Stemina',
    <>
      <p>
        These terms cover our online services, including our website, calculators, Stemina Play and the
        Stemina Classes portal. “We” and “us” mean the company named above. “You” means the person using
        the online services.
      </p>
      <p>
        You can use Play without a Classes account or a tutor. A separate agreement signed offline by a
        parent or guardian governs any tutoring arrangements. Using Stemina does not change that agreement.
      </p>
      <p>
        By signing in or creating an account, you agree to these terms. If you disagree, do not sign in.
        You can use Topics, the periodic table and the calculators without an account.
        Our <a href="/privacy/">Privacy Policy</a> explains how we handle personal information.
      </p>
    </>,
  ],
  [
    'Who can use Stemina',
    <>
      <p>
        Play is for students in Years 7 to 12. You can set up your own Play account.
        Students, parents, guardians and teachers use Classes.
      </p>
      <p>
        If you act for a student, you must have authority to do so. Help them understand what other players can see
        and what happens to files they send to Mina. Use your own account to view their Classes records.
      </p>
    </>,
  ],
  [
    'Your account',
    <>
      <p>
        Use your own account and give accurate details. Keep invitation links, passwords and sign-in codes private.
        A separate family access code lets a student approve a parent or guardian. Share that code only with
        the person you want to give access to.
      </p>
      <p>
        If you see someone else’s records, stop viewing them and email {contact}. Contact us straight away if
        someone else may be using your account.
      </p>
      <p>
        In Classes you can choose to link an Australian mobile number you control. Select <strong>Send SMS code</strong>{' '}
        to request a verification text. Your carrier may charge you. Check the account before entering the code.
        You can skip this step. Read <a href="/privacy/#if-you-link-a-mobile-number-in-classes">what Google receives</a>.
      </p>
    </>,
  ],
  [
    'XP and Reputation (REP)',
    <>
      <p>
        Play is free and has no ads. You earn experience points (XP) through learning and games.
        Your total XP determines your level. You never spend XP.
      </p>
      <p>
        Reputation (REP) is your balance of AI credits. You start with 200 REP. Each time you earn XP,
        you also earn the same amount of REP. Mina’s AI answers use REP. The cost depends on the AI usage
        for each answer. Fractions carry over until they add up to a whole point.
      </p>
      <p>
        If you run out of REP, you can earn more by practising. Your XP and level stay the same when you
        spend REP. You cannot buy, sell or exchange XP or REP for money.
      </p>
    </>,
  ],
  [
    'AI help and marking',
    <>
      <p>
        Mina is an AI study companion. Even if you rename it, you are talking to software. Play sends questions,
        attachments and relevant learning information to Anthropic in the United States. It may also send your
        written working for AI marking. <a href="/privacy/#ai-marking-and-mina">Read what we send and keep</a>.
      </p>
      <p>
        Keep names, contact details and private information out of messages, filenames and uploads. Check
        important answers with a teacher or textbook. AI can make mistakes. Do not rely on Mina for urgent help.
      </p>
      <p>
        AI marking can only raise a mark compared with Play’s initial score. It cannot lower it. These are
        practice marks. For a human review, email {contact} with the question and what you wrote.
        We will review it and tell you the outcome. Teachers mark work in Classes.
      </p>
    </>,
  ],
  [
    'Calculators and exam practice',
    <p>
      Our calculators estimate results using the published data and assumptions shown with each tool.
      Exam-style questions are practice material. Exam boards and admissions authorities do not endorse Stemina.
      Check official results, prerequisites and offers with the relevant authority. We cannot promise a grade,
      ATAR or admission outcome.
    </p>,
  ],
  [
    'Teachers and tutors',
    <>
      <p>
        When using Classes to work with students, you must hold and maintain any clearance your role requires, including
        a Working with Children Check where applicable. Follow the child safety rules that apply to your work.
        Stop working with students and tell us if you lose a required clearance.
      </p>
      <p>
        Use student records only to teach, assess and administer the classes you are authorised to manage.
        Keep records confidential. Check the recipient before sending an invitation or publishing feedback.
        Do not use student details for private marketing or upload their work to another service without authority.
      </p>
      <p>
        Tell students and families what details you give us and share our{' '}
        <a href="/privacy/#classes-and-family-access">Classes privacy information</a> with them.
        Report misdirected material or unauthorised access to {contact} promptly.
      </p>
    </>,
  ],
  [
    'Your work and teaching materials',
    <>
      <p>
        You keep your rights in what you submit. Only share material you have permission to use this way.
        You give us a non-exclusive licence to store, copy and display it to the people entitled to see it,
        and to let our service providers process it for those purposes.
      </p>
      <p>
        In Play this includes processing your answers to calculate progress and recommend practice, and sending
        relevant material to our AI provider for the help and marking described above. It does not give us
        permission to sell your work or use it to train AI models.
      </p>
    </>,
  ],
  [
    'Acceptable use',
    <>
      <p>
        We or our licensors own the software and learning materials we supply. You may use them for study and
        teaching through Stemina. Unless you have permission or the law allows it, you must not scrape, copy in
        bulk, republish or sell them.
      </p>
      <p>You must not use Stemina to do any of the following.</p>
      <ul>
        <li>Harass anyone, impersonate another person or use offensive handles or companion names.</li>
        <li>Share unlawful or harmful material, or disclose someone else’s personal details or work without authority.</li>
        <li>Break assessment rules, cheat in games or manipulate scores.</li>
        <li>Access accounts or files without permission, bypass access controls or disrupt the service.</li>
      </ul>
    </>,
  ],
  [
    'Suspension and closing an account',
    <>
      <p>
        We may restrict access to address a breach of these terms or a risk to someone’s safety, privacy or
        account. We will limit the restriction to what is reasonably necessary. We may close an account for
        a serious or repeated breach.
      </p>
      <p>
        We will explain the reason and give you a chance to respond before we act, unless urgent action is
        needed or doing so would be unsafe or unlawful. In that case we will contact you when it is safe and
        lawful. Email {contact} to ask for a review.
      </p>
      <p>
        You can stop using Stemina at any time. You can <a href="/privacy/#access-correction-deletion-and-complaints">delete your Play account</a> in
        Settings, or email {contact} to close any Stemina account.
      </p>
    </>,
  ],
  [
    'Consumer rights and our liability',
    <>
      <p>
        We will provide our online services with due care and skill. Nothing in these terms excludes or limits
        any guarantee, right, remedy or liability that the Australian Consumer Law or another law protects
        from exclusion or limitation.
      </p>
      <p>
        Exam and admissions authorities make their own decisions. We cannot change their results or offers.
        If an error in Stemina has caused you loss, email {contact} so we can investigate.
      </p>
    </>,
  ],
  [
    'Changes and governing law',
    <>
      <p>
        We may update these terms to reflect changes to Stemina or the law. We will publish the changes here.
        If a change materially reduces your rights or increases your obligations, we will give reasonable
        advance notice where practicable. You can stop using the service if you disagree. Changes do not
        take away rights you already have.
      </p>
      <p>
        South Australian law governs these terms. You and we accept the non-exclusive jurisdiction of
        South Australian courts. This preserves any right you have to bring proceedings where you live.
        For questions or complaints about these terms, email {contact}.
      </p>
    </>,
  ],
];

const privacy: Section[] = [
  [
    'Who handles your information',
    <>
      <p>
        We operate Stemina from South Australia. This policy covers our public website, Play and Classes.
        We use personal information to run accounts, support learning and keep students safe. We do not sell
        personal information, share it with advertisers or use it to train our own AI models.
      </p>
      <p>
        You can browse Topics and use our calculators without signing in. In Play, other players may see your
        handle and school area. If you use Mina, we send what you type and attach to an AI provider overseas.
        In Classes, a linked parent or guardian can see work your teacher shares with your family.
      </p>
      <p>
        You can ask us a question or <a href="#access-correction-deletion-and-complaints">request a copy, correction or deletion</a>{' '}
        at {contact}. You do not need to go through your teacher.
      </p>
    </>,
  ],
  [
    'Calculators, Topics and cookies',
    <>
      <p>
        Calculators run in your browser. This device can remember your entries, grades, school choice,
        curriculum and periodic table formulas. Someone else using the same browser may see them.
        The SACE grade form does not accept statement submissions.
      </p>
      <p>
        Some calculators put entries in the page address as you edit. Anyone with that link can read the
        entries. Opening or reloading the link sends the address to our website host. Check it before you
        use <strong>Save or share result</strong> or send a screenshot.
      </p>
      <p>
        Vercel estimates your state from your IP address to open the relevant ATAR calculator and order Topics.
        On Topics a <code>curriculum</code> cookie remembers the state curriculum for 30 days. Your browser’s
        time zone can also help us suggest a state. We do not use third-party advertising or analytics trackers
        on the website or in Play.
      </p>
    </>,
  ],
  [
    'Accounts and sign-in',
    <>
      <p>
        You give us your email address and may give us a name and backup address. If you sign in with
        Google, it sends us account details such as your name, email address and provider ID.
        A person inviting you can give us your email address before you sign up.
      </p>
      <p>
        We use this information to send invitations and codes, check your identity and give you access to
        the right account. Without a sign-in method we cannot open your private workspace. Session cookies on the
        web and tokens on mobile keep you signed in. We record sign-in attempts to protect accounts.
      </p>
    </>,
  ],
  [
    'Learning in Play',
    <>
      <p>
        We ask for your school, year level, subjects and interests to set up practice. We can use your device’s
        region or IP-based state to sort school search results. We keep your profile, companion choices, lesson
        progress, answers, written working, quiz and assessment results, response times and topic scores.
        We record your XP to track your level. We keep your Reputation (REP) balance and the REP spent on
        Mina’s AI answers so you can see how many AI credits you have left.
      </p>
      <p>
        We keep friend codes, requests, friendships, team details, fixtures and match records. We may use your
        past answers and timing in friend and school matches. Others can see your handle, rank and points.
        They may also see your state, your school’s suburb or that you attend the same school. Keep your name
        and contact details out of your handle.
      </p>
      <p>
        If you request tutoring, staff who manage requests can see the subjects, availability, contact details
        and notes you give us, including a parent’s email if supplied. They can see your topic scores with the
        request if you choose to share them. Matched tutors can assign assessments.
      </p>
      <p>
        You can use Play on its own. If you choose to link your Classes account, Play can use what your tutor
        taught, assigned and marked to suggest what to practise next. A Classes family link does not give
        anyone access to your Mina chats.
      </p>
    </>,
  ],
  [
    'Classes and family access',
    <>
      <p>
        Before you sign in, a tutor or administrator can create a student or family profile, enter names,
        contact details, year level and subjects, link a family and send invitations. A tutor can record a
        student’s date of birth for family lookup. We use these details to enrol students, check access and
        organise lessons.
      </p>
      <p>
        A parent or guardian can request a link using the student’s email address or their name and date of
        birth. We use the details to find the student and seek approval. The student may see the requester’s
        name or email. A match alone does not grant access. Tell us immediately if a link looks wrong.
      </p>
      <p>
        We keep schedules, lesson records, materials, homework, uploaded files, assessments,
        marks and feedback. Teachers use them for their assigned students. Students see their own work and
        published materials. Linked families can see the work and marks shared with them.
      </p>
      <p>
        Classes keeps records of hourly rates, amounts paid, lesson hours and adjustments so families and
        administrators can check their records. Parents and administrators who manage families can see the
        rate. Students cannot.
      </p>
      <p>
        Classes can use your IP-based time zone to schedule reminders. You can change it in your profile.
      </p>
    </>,
  ],
  [
    'If you link a mobile number in Classes',
    <>
      <p>
        You can skip mobile verification and keep using your existing sign-in method. When you select{' '}
        <strong>Send SMS code</strong>, Google Firebase receives your number and uses technical information such
        as your IP address to check the request. Google processes verification in the United States and stores
        the number to prevent spam and abuse across its services.
      </p>
      <p>
        Stopping before you enter the code does not undo that disclosure. If you complete verification,
        we store your verified number and Firebase ID with your account. Email {contact} to request removal.
        Google manages its own records. Read <a href="https://firebase.google.com/docs/auth/web/phone-auth">Google’s phone notice</a>{' '}
        and <a href="https://firebase.google.com/support/privacy">Firebase privacy information</a>.
      </p>
    </>,
  ],
  [
    'AI marking and Mina',
    <>
      <p>
        Mina is an AI tutor in Play. It answers questions in chat, lessons and practice, and suggests study
        topics. AI can also help mark worked answers. Classes teachers mark their students’ work.
        Classes recognises handwritten formulas in your browser.
      </p>
      <p>
        If you ask Mina from our public homepage, Play holds the question in your browser tab during sign-in.
        When you reach Play’s home screen, it sends the question automatically. You do not need to press Send again.
      </p>
      <p>We send the following information to our AI provider, Anthropic, PBC, depending on the task.</p>
      <ul>
        <li>
          For chat, we send your message and recent turns in that conversation. This can include earlier
          attachments as well as new ones, their contents and filenames.
        </li>
        <li>
          For marking, we send the question, marking guide and the working you submit.
        </li>
        <li>
          To tailor help and suggestions, we can send your year level, subjects, interests, tutor style,
          companion name, topics you find difficult and recent study activity, including earlier questions.
        </li>
      </ul>
      <p>
        We do not add your real name, email address or account ID to the AI request. Text, images, documents,
        recordings and filenames can identify you or others. Remove personal details before sending anything.
        You can study lessons without asking Mina a question.
      </p>
      <p>
        Anthropic stores data in the United States and may process requests there, in Australia and in countries
        in Europe and Asia. Its <a href="https://www.anthropic.com/legal/commercial-terms">commercial terms</a>{' '}
        prohibit using our content to train its models. Its standard API policy provides for deletion of inputs
        and outputs within 30 days. Exceptions include safety reviews, suspected misuse, legal requirements and
        different contractual arrangements. See <a href="https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data">Anthropic’s retention policy</a>.
      </p>
      <p>
        <strong>What Stemina keeps.</strong> We keep Mina chats, including attachments, with
        your Play account until you ask us to erase them or your deleted account is erased. Closing the chat
        does not erase them. You cannot reopen old chats in Play. Teachers, parents and guardians cannot open
        them through their own accounts. Email {contact} to ask to see or delete them.
      </p>
      <p>
        Mina can be wrong. AI marking can only raise a mark above Play’s initial score. For a human review,
        email {contact} with the question and what you wrote. We will tell you the outcome.
      </p>
    </>,
  ],
  [
    'Automated decisions',
    <>
      <p>
        Play uses your answers, timing, activity, year level, state, subjects, interests and topic scores to
        mark practice, estimate mastery, award XP and REP and recommend lessons and questions. Play uses your
        subject, rank and recent results to match you for games and update your rank.
        Play uses the AI resources needed for each Mina answer to calculate its REP cost. These calculations
        affect your practice, game rank and how many more questions you can ask Mina. They do not set
        official grades or decide admission.
      </p>
      <p>
        Classes uses the timetable and recorded changes to calculate the lesson hours shown to families.
        The total includes pending entries. An administrator can correct the record.
      </p>
      <p>
        Teachers decide Classes marks. Staff use the information you share to consider tutoring requests.
        If an automated result seems wrong, email {contact} with the question, lesson or match date and
        ask for a person to check it.
      </p>
    </>,
  ],
  [
    'Activity and usage data',
    <>
      <p>
        Play and Classes record page visits, button clicks, feature use and app errors so we can improve the service. We store your
        IP address and browser and device details with this activity and link it to your account when signed in.
        We link browser requests to server logs using a random request ID to investigate errors and
        measure response times. Click tracking does not capture what you type into a field or what is on your screen. We separately
        save the work, messages and forms you submit.
      </p>
      <p>
        Browser activity data is deleted after 30 days. We skip this tracking if your browser sends
        Do Not Track or Global Privacy Control. These choices do not stop security logging or server diagnostics.
        Our diagnostic logs use route templates, status codes, request IDs and timings. They exclude request
        bodies and are kept for up to 30 days. We keep request traces for up to 7 days.
      </p>
      <p>
        Separate audit records include sign-ins, submissions and changes by staff, with the account or
        session, time, IP address, device details and result. We use them to investigate problems and protect
        accounts. They have no fixed automatic deletion date while the account is open. When we erase a deleted
        Play account, we erase the audit records of what its owner did in Play too.
      </p>
    </>,
  ],
  [
    'Email and your choices',
    <>
      <p>
        We send service messages such as codes, invitations, family access requests and reminders. We do not send
        marketing emails. Use the unsubscribe or preference link in an optional email, or email {contact}.
        If you turn off account emails, you will not receive sign-in codes or password resets by email.
        Invitations and family access requests have no opt-out switch.
      </p>
      <p>
        We keep a coded version (a hash) of your email address to remember preferences and stop delivery
        after a hard bounce or spam complaint. Delivery logs can include a masked address, account reference,
        message type, time and outcome.
      </p>
    </>,
  ],
  [
    'Storage and overseas providers',
    <>
      <p>
        Our main account and learning databases use Neon in Sydney, Australia. Our sign-in service runs on
        Vercel in Sydney. We keep Classes teaching files and student uploads on a computer we control in
        Australia. Cloudflare connects your browser to that storage using short-lived access links.
      </p>
      <p>Some providers handle information outside Australia, particularly in the United States and Japan.</p>
      <ul>
        <li>
          Vercel hosts our sites. Vercel and Cloudflare are US providers with networks in several countries.
          They process connection details and requests to deliver pages and files.
        </li>
        <li>
          Resend, a US provider, handles email addresses and message contents for Play, Classes and sign-in,
          including verification codes. Our sending region is Tokyo, Japan. Resend stores data in the United States.
        </li>
        <li>
          Google can process sign-in details in the United States. The sections on{' '}
          <a href="#if-you-link-a-mobile-number-in-classes">mobile verification</a> and{' '}
          <a href="#ai-marking-and-mina">AI</a> explain what Google Firebase and Anthropic receive.
        </li>
      </ul>
      <p>
        Where Australian privacy law requires it, we will take reasonable steps before disclosing personal
        information overseas to ensure the recipient handles it in line with the Australian Privacy Principles.
      </p>
    </>,
  ],
  [
    'Retention and security',
    <>
      <p>
        We keep account, learning and Classes records to run our online services, respond to requests and
        meet legal obligations. We do not have a single expiry date for these records. The separate periods for
        Mina and click tracking are explained above. We may need to retain some records after account closure
        to resolve a dispute or meet record-keeping duties.
      </p>
      <p>
        We use sign-in checks, role-based permissions and time-limited file links to restrict access.
        If you suspect a breach, email {contact} without sending passwords, codes or student files.
        Where the law requires it, we will notify people at risk of serious harm and the Office of
        the Australian Information Commissioner (OAIC) of a data breach.
      </p>
    </>,
  ],
  [
    'Access, correction, deletion and complaints',
    <>
      <p>
        <strong>Delete your Play account.</strong> Learners can do this in Play under Settings, Delete account.
        The account closes straight away, you are signed out on every device, and other learners no longer see
        you in leaderboards or friends. For 30 days you can email {contact} to bring it back. After 30 days we
        permanently erase the account, its sign-in details, learning records, Mina chats and files, match
        records, tutoring requests and activity records.
      </p>
      <p>
        <strong>What stays after that.</strong> We keep your email choices as a hash, and a record that the
        account was erased, which has no name or contact details. Other learners keep their own match results, without your name or answers. Backup
        copies are removed as they expire. A Classes account is separate and is not affected.
      </p>
      <p>
        <strong>Erase other information.</strong> Email {contact} to have other information we hold about you
        erased, or to have your Play account erased sooner. We will do this unless we need to keep a record for a reason described under Retention and security.
      </p>
      <p>
        Email {contact} to access or correct information, remove a number, delete a chat or close a Classes
        account. Tell us which account and service you mean.
        A parent or guardian can help. We may need to check your identity or authority to act for a student.
        Never send a password or verification code.
      </p>
      <p>
        To complain, tell us what happened and what you would like us to do. We will check the relevant records,
        investigate with the people involved and explain our decision and any action we take. We aim to
        respond within 30 days. If you are unhappy with the response or have no reply after 30 days,
        you can <a href="https://www.oaic.gov.au/privacy/privacy-complaints/lodge-a-privacy-complaint-with-us">contact the OAIC</a>{' '}
        about a complaint within its powers.
      </p>
    </>,
  ],
  [
    'Students and changes',
    <p>
      Ask a trusted adult for help if anything here is unclear. You can ask us for a copy of this policy in
      another format. We will publish updates here. If a change materially affects how we handle personal
      information, we will tell you in the service or by email where practicable. We will ask for consent
      where the law requires it.
    </p>,
  ],
];

const accessibility: Section[] = [
  [
    'Get help with a barrier',
    <p>
      If a page, diagram, timed question or class file is hard to use, email {contact}. Tell us which
      page or activity you were using, what got in the way and what would help. You can include your device,
      browser or assistive technology if useful. You do not need to tell us about a diagnosis.
    </p>,
  ],
  [
    'Request another format',
    <p>
      Ask us for the material in a format you can use, such as a text description of a diagram. If there is
      a deadline, tell us when the work is due and contact your tutor too. Please leave out student records,
      passwords, codes and private links. We use your message to investigate the issue and reply to you.
    </p>,
  ],
];

const sectionId = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function LegalPage({ kind }: { kind: 'terms' | 'privacy' | 'accessibility' }) {
  const title = { terms: 'Terms of Use', privacy: 'Privacy Policy', accessibility: 'Accessibility' }[kind];
  const sections = { terms, privacy, accessibility }[kind];
  useEffect(() => {
    // The client renders after the initial fragment navigation in development.
    if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  }, []);
  return (
    <>
      <main className="mx-auto max-w-3xl px-6 py-8 text-ink sm:py-12 [&_a]:underline [&_a]:underline-offset-4">
      <div className="flex items-center justify-between">
        <a href="/" aria-label="Stemina home">
          <SteminaLogo className="h-8 w-auto" />
        </a>
        <SkinPicker />
      </div>
      <h1 className="mt-8 font-display text-2xl leading-tight font-semibold sm:text-3xl">Stemina {title}</h1>
      <p className="mt-3 text-sm text-ink-2">Stemina is a business name of Vertile AI Pty Ltd (ABN 11 688 480 499).</p>
      <p className="mt-1 text-sm text-ink-2">Last updated {kind === 'privacy' ? '31 December 2026' : '30 December 2026'}</p>
      <p className="mt-1 text-sm font-semibold text-ink-2">Draft – not legally reviewed</p>
      {kind !== 'accessibility' && (
        <details className="mt-6 border-y border-line py-4">
          <summary className="cursor-pointer font-semibold">Jump to a section</summary>
          <nav aria-label="On this page">
            <ol className="mt-3 list-decimal gap-8 pl-5 text-sm leading-relaxed sm:columns-2">
              {sections.map(([heading]) => (
                <li key={heading} className="break-inside-avoid py-1">
                  <a href={`#${sectionId(heading)}`}>{heading}</a>
                </li>
              ))}
            </ol>
          </nav>
        </details>
      )}
      {sections.map(([heading, content], i) => (
        <section key={heading} id={sectionId(heading)} className="mt-8 scroll-mt-6">
          <h2 className="font-display text-xl leading-tight font-semibold">{i + 1}. {heading}</h2>
          <div className="mt-2 space-y-3 leading-relaxed [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6">
            {content}
          </div>
        </section>
      ))}
      </main>
      <SiteFooter tone="paper" />
    </>
  );
}
