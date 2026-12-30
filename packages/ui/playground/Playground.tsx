import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, CopyButton, IconSegments, ReactionButton, SendButton, ThemeButton } from '../src/web';
import { setSound, Stage, useSound } from '../src/web/motion';
import { catalogue } from './catalogue';
import { Featured, Tool } from './Featured';
import './playground.css';
import './catalogue.css';
import './studio.css';

function Group({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className={`pg-group pg-${title.toLowerCase()}`}>
      <header><h2>{title}</h2>{action}</header>
      <div className="pg-grid">{children}</div>
    </section>
  );
}

function Sample({ name, hint, children }: { name: string; hint?: string; children: ReactNode }) {
  return (
    <figure className="pg-sample">
      <div className="pg-stage">{children}</div>
      <figcaption><strong>{name}</strong>{hint && <span>{hint}</span>}</figcaption>
    </figure>
  );
}

const views = [
  { value: 'category', label: 'By category', icon: 'category', track: 'demo.category' },
  { value: 'time', label: 'Recent', icon: 'schedule', track: 'demo.time' },
  { value: 'popular', label: 'Popular', icon: 'local_fire_department', track: 'demo.popular' },
];

function Buttons({ theme, toggle }: { theme: 'light' | 'dark'; toggle: () => void }) {
  const [delivery, setDelivery] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [vote, setVote] = useState('');
  const [view, setView] = useState('category');
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (delivery === 'idle') return;
    const sending = delivery === 'sending';
    const timer = setTimeout(() => setDelivery(sending ? 'sent' : 'idle'), sending ? 900 : 1500);
    return () => clearTimeout(timer);
  }, [delivery]);
  return (
    <Group title="Compact controls">
      <Sample name="Copy" hint="Copy the code">
        <div className="pg-code">A7K3F2<CopyButton label="Copy sample code" data-track="demo.copy" value="A7K3F2" /></div>
      </Sample>
      <Sample name="Send" hint={delivery === 'idle' ? 'Simulate sending' : delivery === 'sent' ? 'Sent · demo' : 'Sending…'}>
        <form onSubmit={e => { e.preventDefault(); setDelivery('sending'); }}>
          <SendButton label="Simulate sending" data-track="demo.send" state={delivery} />
        </form>
      </Sample>
      <Sample name="Reaction" hint={vote || 'Choose one'}>
        {['Like', 'Dislike'].map(name => (
          <ReactionButton key={name} label={name} data-track={'demo.' + name.toLowerCase()}
            icon={name === 'Like' ? 'thumb_up' : 'thumb_down'} pressed={vote === name} onClick={() => setVote(vote === name ? '' : name)} />
        ))}
      </Sample>
      <Sample name="Theme" hint={theme === 'dark' ? 'Dark' : 'Light'}>
        <ThemeButton theme={theme} onClick={toggle} data-track="demo.theme" />
      </Sample>
      <Sample name="Segmented" hint={views.find(item => item.value === view)?.label}>
        <IconSegments label="Choose a view" items={views} value={view} onChange={setView} />
      </Sample>
      <Sample name="Press" hint={count ? 'Count · ' + count : 'Press and release'}>
        <Button data-track="demo.press" size="md" icon="bolt" onClick={() => setCount(count + 1)}>Add one</Button>
      </Sample>
    </Group>
  );
}


const groups = Object.keys(catalogue);
const entries = groups.flatMap(group => catalogue[group].map(entry => ({ ...entry, group })));
type Entry = typeof entries[number];

function Scene({ entry }: { entry: Entry }) {
  return entry.stage ? <Stage look={entry.stage} className="pg-live pg-staged">{entry.view}</Stage> : <div className="pg-live">{entry.view}</div>;
}
function Gallery({ items, onOpen }: { items: Entry[]; onOpen: (entry: Entry) => void }) {
  return <div className="pg-examples">
    {items.map(entry => (
      <figure key={entry.ids} className="pg-example" data-reference={entry.ids} data-wide={entry.wide}>
        <Scene entry={entry} />
        <figcaption>
          <div><strong>{entry.name}</strong>{entry.hint && <span>{entry.hint}</span>}</div>
          <Tool icon="expand" label={'Expand ' + entry.name} onClick={() => onOpen(entry)} />
        </figcaption>
      </figure>
    ))}
  </div>;
}

function Detail({ entry, onClose, navigate }: { entry: Entry; onClose: () => void; navigate: (step: number) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [iteration, reset] = useState(0);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog className="pg-detail" ref={dialog} aria-label={entry.name} onClose={onClose}
    onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
    <div className="pg-example" data-reference={entry.ids} data-wide={entry.wide}>
      <header>
        <div><span>{entry.group}</span><h2>{entry.name}</h2></div>
        <Tool icon="reset" label="Reset example" onClick={() => reset(iteration + 1)} />
        <Tool icon="close" label="Close preview" onClick={() => dialog.current?.close()} />
      </header>
      <Scene key={entry.ids + iteration} entry={entry} />
      <footer><p>{entry.hint}</p>
        <Tool icon="back" label="Previous example" onClick={() => navigate(-1)} />
        <Tool icon="next" label="Next example" onClick={() => navigate(1)} />
      </footer>
    </div>
  </dialog>;
}

const picks = [
  ['Switches', '26-switch-sky', '26-switch-metal', '26-switch-jelly'],
  ['Counters', '38-count-drop', '38-count-matrix', '38-count-rocker'],
  ['Buttons', '29-button-plane', '29-button-glass', '29-button-magnet'],
  ['Progress', '27-progress-lego', '27-progress-liquid', '27-progress-ink'],
  ['Loaders', '30-loading-radar', '30-loading-tape', '30-loading-rocket'],
  ['Navigation', '37-nav-bookmark', '37-nav-ink', '37-nav-spotlight'],
  ['Cards', '23-card-tech', '03-rm17-02', '03-rm17-01', '07-rm09-04', '20-brut-flip'],
].map(([group, ...ids]) => ({ group, items: ids.map(id => entries.find(e => e.ids.split(' ').includes(id))!) }));

export function Playground() {
  const [category, choose] = useState(() => decodeURIComponent(location.hash.slice(1)) || 'Highlights');
  const [query, search] = useState('');
  const [selected, select] = useState<Entry | null>(null);
  useEffect(() => {
    const route = () => {
      choose(decodeURIComponent(location.hash.slice(1)) || 'Highlights');
      search('');
      select(null);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', route);
    return () => window.removeEventListener('hashchange', route);
  }, []);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    setTheme(next);
  };
  const sound = useSound();
  const term = query.toLowerCase().trim();
  const active = groups.includes(category) ? category : 'Highlights';
  const highlights = !term && active === 'Highlights';
  const shown = highlights ? entries : entries.filter(item => term ? [item.name, item.group, item.ids].join(' ').toLowerCase().includes(term) : item.group === active);
  return (
    <main className="pg">
      <aside className="pg-side">
        <div className="pg-tools"><a href="#Highlights" onClick={() => search('')}>Playground</a>
          <Tool icon={sound ? 'sound' : 'silent'} label={sound ? 'Turn sound off' : 'Turn sound on'} onClick={() => setSound(!sound)} />
          <ThemeButton theme={theme} onClick={toggle} data-track="demo.toolbar.theme" />
        </div>
        <div className="pg-browse">
          <input type="search" aria-label="Search components" placeholder="Search components" value={query} onChange={e => search(e.target.value)} />
          <select aria-label="Browse components" value={term ? '' : active}
            onChange={e => { search(''); location.hash = e.target.value; window.scrollTo(0, 0); }}>
            {term && <option value="" disabled>Search results</option>}
            {['Highlights', ...groups].map(name => <option key={name}>{name}</option>)}
          </select>
        </div>
        <nav aria-label="Component categories">
          {['Highlights', ...groups].map(name => (
            <a key={name} href={'#' + name} aria-current={!term && active === name ? 'page' : undefined}
              onClick={() => { search(''); window.scrollTo(0, 0); }}>{name}<span>{catalogue[name]?.length}</span></a>
          ))}
        </nav>
      </aside>
      <div className="pg-page">
        <header className="pg-title">
          <h1>{term ? 'Search results' : active}</h1>
          <span>{shown.length} {term ? shown.length === 1 ? 'match' : 'matches' : 'examples'}</span>
        </header>
        {highlights ? <>
          <Featured expand={id => select(entries.find(e => e.ids === id)!)} />
          {picks.map(({ group, items }) => <section key={group} className="pg-group">
            <header><h2>{group}</h2><a href={'#' + group}>View all {catalogue[group].length} →</a></header>
            <Gallery items={items} onOpen={select} />
          </section>)}
          <Buttons theme={theme} toggle={toggle} />
        </> : <Gallery items={shown} onOpen={select} />}
        {!shown.length && <p>No matches. <button className="pg-action" onClick={() => search('')}>Clear search</button></p>}
      </div>
      {selected && <Detail entry={selected} onClose={() => select(null)}
        navigate={step => select(shown[(shown.indexOf(selected) + step + shown.length) % shown.length])} />}
    </main>
  );
}
