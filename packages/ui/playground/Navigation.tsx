import { useEffect, useState } from 'react';
import { menus, navs, notices, pulls, useOnce } from '../src/motion';
import { Button, Icon } from '../src/web';
import { ConfirmDialog, Filed, Island, NavBar, NoticeStack, Pager, PullToRefresh, RadialMenu, Receipt, SceneView, Select, SheetStage, Tabs, useStill, type NoticeItem } from '../src/web/motion';
import { sample, type Collection } from './example';

const places = [
  { key: 'Home', label: 'Home', icon: 'home' },
  { key: 'Explore', label: 'Explore', icon: 'search' },
  { key: 'Create', label: 'Create', icon: 'draw' },
  { key: 'Inbox', label: 'Inbox', icon: 'mail', badge: 2 },
  { key: 'Me', label: 'Me', icon: 'person' },
];
const media = [
  { key: 'Note', label: 'Note', icon: 'edit_note' },
  { key: 'Photo', label: 'Photo', icon: 'image' },
  { key: 'Film', label: 'Film', icon: 'movie' },
  { key: 'Link', label: 'Link', icon: 'link' },
];
/** A small screen: its title at the top and the bar at the bottom (tabs: at the top, their section under them). The look's
 *  stage draws the rest of the screen. */
const screen = { alignSelf: 'stretch', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 } as const;
function Nav({ name, look, labels }: { name: string; look: navs.NavLook; labels?: string[] }) {
  const [value, set] = useState(labels?.[0] ?? 'Explore');
  if (labels) return <div style={{ ...screen, justifyContent: 'flex-start' }}><Tabs label={name} items={labels.map(key => ({ key, label: key }))} look={look} value={value} onChange={set} /></div>;
  return <div style={screen}><p className="text-16 font-bold">{value}</p>
    <NavBar label={name} items={places.map(({ icon, ...p }) => ({ ...p, icon: <Icon name={icon} className="ms-outline" /> }))} look={look} value={value} onChange={set} /></div>;
}
const nav = (ids: string, name: string, look: navs.NavLook, labels?: string[]) => sample(ids, name, <Nav name={name} look={look} labels={labels} />,
  look.drag ? 'Tap or drag along the bar' : undefined, look.stage);
function Pages() {
  const [page, set] = useState(1);
  return <div style={screen}><p className="text-16 font-bold">Page {page + 1} of 5</p><Pager count={5} value={page} onChange={set} /></div>;
}
function Wheel({ look }: { look: menus.MenuLook }) {
  const [chosen, set] = useState('');
  return <div className="pg-stack"><div className="pg-center"><RadialMenu items={media} label="Add media" look={look} onPick={set} /></div>
    <p>{chosen ? chosen + ' added' : 'Tap the plus'}</p></div>;
}
const wheel = (id: string, name: string, look: menus.MenuLook, hint?: string) => sample(id, name, <Wheel look={look} />, hint, look.stage);
function ListMenu({ name, look }: { name: string; look: menus.SelectLook }) {
  const [value, set] = useState('Photo');
  // Room under the button for the open list, so it shows whole inside the tile.
  return <div style={{ minHeight: 216 }}><Select label={name} options={media.slice(0, 3)} value={value} onChange={set} look={look} /></div>;
}
const list = (ids: string, name: string, look: menus.SelectLook) => sample(ids, name, <ListMenu name={name} look={look} />, '', look.stage);

/** The list under a pull: a title and rows in the scene's own colours. The first rows are there at rest; each refresh
 *  brings in the next of `fresh` at the top. */
interface Feed { title: string; icon: string; tint: string; rows: string[]; fresh: string[] }
const feeds = {
  jelly: { title: 'Albums', icon: 'image', tint: '#2f7bff', rows: ['Sunset pier', 'Mountain mist', 'Old harbour'], fresh: ['Deep blue', 'Sea glass', 'Night swim'] },
  duck: { title: 'Surf log', icon: 'edit_note', tint: '#1d8fe0', rows: ['Bells Beach', 'Noosa', 'Margaret River'], fresh: ['Bondi at dawn', 'Snapper Rocks', 'The Pass'] },
  fishing: { title: 'Catch diary', icon: 'pets', tint: '#ff8a3c', rows: ['Silver bream', 'Flathead', 'Whiting'], fresh: ['Blue groper', 'Snapper', 'Tailor'] },
  lamp: { title: 'Night reading', icon: 'menu_book', tint: '#e0a23a', rows: ['The Hobbit', 'Dune', 'Persuasion'], fresh: ['Middlemarch', 'Kindred', 'Emma'] },
  capsule: { title: 'Prize shelf', icon: 'star', tint: '#ef3b48', rows: ['Mint robot', 'Tiny cactus', 'Lucky cat'], fresh: ['Gold star', 'Moon rabbit', 'Paper crane'] },
  coffee: { title: 'Orders', icon: 'schedule', tint: '#8a5228', rows: ['Flat white', 'Long black', 'Piccolo'], fresh: ['Cortado', 'Magic', 'Mocha'] },
  rocket: { title: 'Launches', icon: 'bolt', tint: '#6a4fd8', rows: ['Apollo 11', 'Voyager 1', 'Hubble'], fresh: ['Artemis', 'Juno', 'Cassini'] },
  rainbow: { title: 'Forecast', icon: 'light', tint: '#22b8cf', rows: ['Showers', 'Overcast', 'Drizzle'], fresh: ['Clearing', 'Sunny spells', 'Rainbow'] },
  vinyl: { title: 'Playlist', icon: 'play_circle', tint: '#d6338a', rows: ['Side A', 'Night drive', 'Slow jam'], fresh: ['B-side', 'Encore', 'Live take'] },
  leap: { title: 'Pond prizes', icon: 'trophy', tint: '#2e9e52', rows: ['Day streak', 'First quiz', 'Perfect week'], fresh: ['Lily pad bonus', 'Long leap', 'Pond champion'] },
  paper: { title: 'Watch list', icon: 'movie', tint: '#d8432e', rows: ['Moon Express', 'The Projectionist', 'Paper Moon'], fresh: ['Matinee', 'Double feature', 'Late show'] },
  buoy: { title: 'Tides', icon: 'schedule', tint: '#ee3b30', rows: ['Morning tide', 'Slack water', 'Neap tide'], fresh: ['Spring tide', 'King tide', 'Ebb'] },
  magnet: { title: 'Experiments', icon: 'science', tint: '#d92c3a', rows: ['Iron filings', 'Compass', 'Electromagnet'], fresh: ['Paper clips', 'Steel wool', 'Nails'] },
  titrate: { title: 'Titrations', icon: 'science', tint: '#e0328a', rows: ['Rough titre', 'Trial 1', 'Trial 2'], fresh: ['Trial 3', 'Concordant', 'Endpoint'] },
  prism: { title: 'Spectra', icon: 'light', tint: '#7c5cff', rows: ['Sodium lamp', 'Neon tube', 'Sunlight'], fresh: ['Hydrogen', 'Helium', 'Mercury'] },
  stirrer: { title: 'Solutions', icon: 'science', tint: '#6a3ad8', rows: ['Copper sulfate', 'Saline', 'Sugar water'], fresh: ['Food dye', 'Indicator', 'Brine'] },
  sine: { title: 'Curves', icon: 'function', tint: '#6a4bf0', rows: ['Parabola', 'Circle', 'Hyperbola'], fresh: ['Sine', 'Cosine', 'Tangent'] },
  mitosis: { title: 'Slides', icon: 'science', tint: '#2fae6d', rows: ['Onion skin', 'Cheek cell', 'Pond water'], fresh: ['Prophase', 'Metaphase', 'Anaphase'] },
} satisfies Record<string, Feed>;
function Rows({ feed, n }: { feed: Feed; n: number }) {
  const fresh = Array.from({ length: n }, (_, i) => feed.fresh[i % feed.fresh.length]).reverse();
  return <div className="pg-rows">
    <p>{feed.title}<span>{feed.rows.length + n}</span></p>
    {[...fresh, ...feed.rows].map((name, i) => <div key={n - i} className={i === 0 && n ? 'pg-row pg-row-new' : 'pg-row'}>
      <span style={{ background: feed.tint }}><Icon name={feed.icon} className="text-20" /></span>
      <b>{name}</b>{i === 0 && n ? <Icon name="check_circle" label="New" className="text-20" /> : <small>{12 + ((name.length * 7) % 40)}</small>}
    </div>)}
  </div>;
}
function Pull({ look, feed }: { look: pulls.PullLook; feed: Feed }) {
  const [working, set] = useState(false);
  const [count, bump] = useState(0);
  useEffect(() => {
    if (!working) return;
    const timer = setTimeout(() => { set(false); bump(n => n + 1); }, 1650);
    return () => clearTimeout(timer);
  }, [working]);
  return <PullToRefresh className="pg-pull" look={look} refreshing={working} onRefresh={() => set(true)}>
    <Rows feed={feed} n={count} />
  </PullToRefresh>;
}
const pull = (id: string, name: string, key: keyof typeof feeds) => sample(id, name, <Pull look={pulls[key]} feed={feeds[key]} />, 'Pull the list down', pulls[key].stage);


const news: NoticeItem[] = [
  { id: 'b', title: 'New comment', body: 'Ana replied to your sketch', kind: 'comment' },
  { id: 'a', title: 'Prints exported', body: '12 pages, 4 MB', kind: 'saved' },
  { id: 'c', title: 'Storage almost full', body: '200 MB left', kind: 'warning' },
];
function Notices({ kind }: { kind: string }) {
  // The receipt starts out shown, so its tile is not empty at rest.
  const [open, set] = useState(kind === 'receipt');
  const [n, bump] = useState(kind === 'receipt' ? 1 : 0);
  const [items, update] = useState<NoticeItem[]>(news);
  const k = useOnce(n + 1, 900, useStill());
  const close = () => set(false);
  const add = () => bump(v => v + 1);
  const key = (text: string, act: () => void) => <Button variant="secondary" size="sm" onClick={act}>{text}</Button>;
  if (kind === 'dialog') return <div className="pg-center">{key('Save changes', () => set(true))}
    <ConfirmDialog open={open} title="Save changes?" body="Keep this version of your draft." confirmLabel="Save" doneTitle="Changes saved" onConfirm={add} onClose={close} /></div>;
  if (kind === 'sheet') return <SheetStage title="View options" open={open} onClose={close}
    sheet={<div className="pg-center">{['Grid', 'List'].map((t, i) => <Button variant="secondary" size="sm" key={t} onClick={() => { bump(i); close(); }}>{t}</Button>)}</div>}>
    <div data-stage="light" className="pg-stack bg-bg text-ink" style={{ padding: 16 }}><p className="text-16 font-bold">Summer prints</p>
      <div className="pg-center">{['rgb(240 170 120)', 'rgb(120 180 220)', 'rgb(160 210 150)'].map(c => <span key={c} style={{ flex: 1, height: 44, borderRadius: 10, background: `linear-gradient(160deg, white, ${c})` }} />)}</div>
      {key(n ? 'View as list' : 'View as grid', () => set(true))}</div></SheetStage>;
  if (kind === 'filed') return <div className="pg-stack"><Filed titles={['Exported', 'New comment', 'Saved']} run={n + 1} />{key('File all', add)}</div>;
  if (kind === 'island') return <div style={{ alignSelf: 'stretch', flex: 1 }}><Island title="2 new files" badge={<Icon name="inbox" />} files={['Postcard.svg', 'Prints.pdf']} open={open} onOpenChange={set} /></div>;
  if (kind === 'receipt') return <div className="pg-receipt">{key('Save a copy', () => { add(); set(true); })}
    <Receipt notice={open ? { id: n, title: 'Copy saved', body: 'Version ' + n } : null} onClose={close} onUndo={() => { bump(n - 1); close(); }} className="bottom-0" /></div>;
  if (kind === 'toast') return <div className="pg-stack"><div className="pg-center"><SceneView scene={notices.toast} frame={{ v: k, text: 'Settings saved' }} width={264} /></div>
    <div className="pg-center">{key('Save again', add)}</div></div>;
  return <div className="pg-stack">{key('Add a notice', () => { add(); update([{ id: String(n), title: 'Draft ' + (n + 1) + ' saved', body: 'Swipe to dismiss', kind: 'saved' }, ...items]); })}
    <NoticeStack items={items} onDismiss={id => update(s => s.filter(i => i.id !== id))} /></div>;
}
const notice = (id: string, name: string, kind: keyof typeof notices.stages) => sample(id, name, <Notices kind={kind} />, '', notices.stages[kind]);
export const navigation: Collection = {
  Navigation: [
    nav('37-nav-label 16-geo-nav', 'Open label', navs.label), nav('37-nav-island', 'Floating island', navs.island),
    nav('37-nav-spring', 'Spring', navs.spring), nav('37-nav-lens', 'Lens', navs.lens),
    nav('37-nav-flip', 'Flip tiles', navs.flip), nav('37-nav-orbit', 'Orbit', navs.orbit),
    nav('37-nav-bookmark', 'Bookmark', navs.bookmark), nav('37-nav-spotlight', 'Spotlight', navs.spotlight),
    nav('37-nav-split', 'Split islands', navs.split), nav('37-nav-ink', 'Ink', navs.ink),
    nav('21-diffuse-dock', 'Glowing dock', navs.glowDock),
    nav('17-ice-tabs 32-glow-ratio', 'Segmented', navs.pill, ['Day', 'Week', 'Month']),
    nav('18-mono-tabs', 'Underline', navs.underline, ['All', 'Recent', 'Saved']),
    nav('19-neumorph-tabs', 'Mode keys', navs.keys, ['Calm', 'Focus', 'Sleep']),
    nav('20-brut-tabs', 'Day picker', navs.slide, ['Saturday', 'Sunday']),
    sample('16-geo-pager', 'Pagination', <Pages />, '', navs.dots.stage),
  ],
  Menus: [
    wheel('06-rm01-01', 'Radial', menus.ring), wheel('06-rm01-02', 'Ink drop', menus.drop),
    wheel('06-rm01-03', 'Horizontal rail', menus.pull, 'Drag to pick'), wheel('06-rm01-04', 'Vertical rail', menus.pick, 'Drag to pick'),
    list('16-geo-select 32-glow-select', 'Unfold', menus.unfold), list('17-ice-dropdown 18-mono-menu', 'Sliding plate', menus.slide),
    list('19-neumorph-menu', 'Recessed', menus.sink), list('20-brut-select', 'Wipe', menus.wipe),
  ],
  Notifications: [
    notice('08-rm16-01', 'Expanding island', 'island'), notice('08-rm16-02 21-diffuse-notices', 'Notice stack', 'stack'),
    notice('08-rm16-03 20-brut-notice', 'Receipt with undo', 'receipt'), notice('08-rm16-04', 'Archive', 'filed'),
    notice('17-ice-toast', 'Confirmation', 'toast'), notice('17-ice-modal 09-dialog 18-mono-dialog 19-neumorph-dialog', 'Save dialog', 'dialog'),
    notice('25-tool-sonner-vaul', 'Bottom sheet', 'sheet'),
  ],
  'Pull to refresh': [
    pull('36-pull-jelly', 'Jelly ring', 'jelly'), pull('36-pull-duck', 'Surfing duck', 'duck'),
    pull('36-pull-cat', 'Fishing cat', 'fishing'), pull('36-pull-lamp', 'Light cord', 'lamp'),
    pull('36-pull-capsule', 'Capsule', 'capsule'), pull('36-pull-coffee', 'Espresso', 'coffee'),
    pull('36-pull-rocket', 'Slingshot', 'rocket'), pull('36-pull-rainbow', 'Rainbow', 'rainbow'),
    pull('36-pull-vinyl', 'Record player', 'vinyl'), pull('36-pull-frog', 'Frog', 'leap'),
    pull('15-pull-refresh', 'Paper', 'paper'), pull('buoy', 'Buoy', 'buoy'), pull('magnet', 'Magnet', 'magnet'),
    pull('titrate', 'Colour change', 'titrate'), pull('prism', 'Prism', 'prism'), pull('stirrer', 'Stirrer', 'stirrer'),
    pull('sine', 'Sine wave', 'sine'), pull('mitosis', 'Cell division', 'mitosis'),
  ],
};
