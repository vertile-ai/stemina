import { Link } from 'react-router';
import { Wordmark } from '../../ui/Wordmark';
import { ThemeToggle } from '../../app/Shell';
import { Card, CardTitle } from '../../ui';

const KEEP: [string, string][] = [
  ['Your account', 'We use your name and email to sign you in, usually with a one-time code. If you choose Google, we receive account details from Google. Our providers may process data in the United States and Japan.'],
  ['Your learning', 'Play uses your school, year, interests, subjects, answers, progress and topic scores to suggest practice. You can use Play on its own. If you choose to link Classes, Play can also use topics and marks from your tutor to suggest practice.'],
  ['XP and Reputation (REP)', 'We track your total XP to calculate your level. REP is your balance of AI credits. We record how much REP each Mina answer uses. Spending REP never reduces your XP or level.'],
  ['What others can see', 'We keep friendships, match results, answers and timing. Others can see your handle, rank and points, and sometimes your state or school suburb. Keep your name and contact details out of your handle.'],
  ['Mina and AI', 'Mina is an AI tutor. We send Anthropic in the United States your questions, attachments, recent chat and study details, such as your year and difficult topics. We do not add your name, email or account ID. Leave personal details out of messages, uploads and filenames.'],
  ['Your chats', 'We keep chats and files until you ask us to erase them or your deleted account is erased. Closing the chat does not erase them. Your family and teachers cannot open your chats in their accounts. Anthropic’s usual API retention is up to 30 days, with exceptions. Its commercial terms prohibit training on this content.'],
  ['Practice marks', 'We may send written working to Anthropic for marking. AI can only raise a mark above the initial score. It can make mistakes. Email us with the question and what you wrote for a human review.'],
  ['Your activity', 'We log account activity for security. We use clicks, page visits and request timings to improve Stemina. A random request ID helps us trace errors. We link your IP address and browser and device details to this activity when signed in. Click tracking does not capture what you type into a field or what is on your screen. Browser activity data is deleted after 30 days. We skip this tracking if your browser sends Do Not Track or Global Privacy Control. Security logs have no fixed automatic deletion date while your account is open.'],
  ['Deleting your account', 'You can delete your account in Settings. It closes straight away. After 30 days we permanently erase it with your learning records, chats, matches and activity logs. Until then you can ask us to bring it back.'],
];

export default function Privacy() {
  return (
    <main className="mx-auto box-border flex min-h-dvh max-w-[760px] flex-col gap-6 px-4 py-8 sm:px-6">
      <Link to="/" aria-label="Stemina home" className="flex items-center gap-2.5 text-ink no-underline hover:text-ink">
        <Wordmark />
      </Link>
      <h1 className="text-28 leading-tight font-bold sm:text-40">What we keep</h1>
      <p className="text-16 leading-normal text-ink-2">
        Play is free and has no ads. We do not sell your information.
      </p>
      <Card className="flex flex-col gap-5">
        {KEEP.map(([t, d]) => (
          <div key={t} className="flex flex-col gap-1">
            <CardTitle>{t}</CardTitle>
            <p className="text-14 leading-normal text-ink-2">{d}</p>
          </div>
        ))}
      </Card>
      <p className="text-14 leading-normal text-ink-2">
        To see or correct your information, have your information or Mina chats erased, or make a complaint,
        email <a href="mailto:hello@stemina.com.au">hello@stemina.com.au</a>. A parent or guardian can help.
        Read the <a href="https://stemina.com.au/privacy/">Privacy Policy</a> and{' '}
        <a href="https://stemina.com.au/terms/">Terms of Use</a>.
      </p>
      <ThemeToggle />
    </main>
  );
}
