// The right rail of the /tools/topics pages: what STEMina Play adds to the reading, and the way in.
import { ArrowRight, MessageSquare, Swords, Trophy, Zap, type LucideIcon } from 'lucide-react';
import { PLAY_URL } from '../home/ui';
import { primaryButton } from '../ui';

const FEATURES: { icon: LucideIcon; title: string; line: string }[] = [
  { icon: Swords, title: 'Ranked duels', line: 'Quiz another student, head to head.' },
  { icon: Trophy, title: 'Climb the ladder', line: 'Bronze to Challenger on a live leaderboard.' },
  { icon: Zap, title: 'Daily quests', line: 'Complete quests to ask Mina more questions.' },
  { icon: MessageSquare, title: 'Ask Mina', line: 'Help with the step you are stuck on.' },
];

export function PlayPromo({ topic }: { topic?: string }) {
  // Lower-case the first letter of a topic name unless it starts an acronym ("Kinematics" → "kinematics", "DNA …" stays).
  const subject = topic ? topic.replace(/^[A-Z](?![A-Z])/, (c) => c.toLowerCase()) : 'it';
  return (
    <div className="flex flex-col gap-4 rounded-sm bg-navy p-5 text-on-navy">
      <span className="text-xs font-semibold tracking-[0.04em] text-on-navy-2 uppercase">STEMina Play</span>
      <h2 className="font-display text-lg leading-snug font-semibold">Read it here. Prove it in Play.</h2>
      <p className="text-sm leading-normal text-on-navy-2">Topics is the reading. Play turns {subject} into a game.</p>
      <ul className="flex flex-col gap-3">
        {FEATURES.map(({ icon: Icon, title, line }) => (
          <li key={title} className="flex items-start gap-3 text-sm">
            <Icon aria-hidden size={20} className="flex-none text-accent" />
            <span className="flex flex-col">
              <span className="font-bold">{title}</span>
              <span className="text-on-navy-2">{line}</span>
            </span>
          </li>
        ))}
      </ul>
      <a href={`${PLAY_URL}/sign-up`} className={`${primaryButton.replace('h-10', 'h-11')} w-full`}>
        Play free
      </a>
      <a href="/" className="inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-on-navy underline underline-offset-4">
        See how Play works
        <ArrowRight aria-hidden size={16} />
      </a>
    </div>
  );
}
