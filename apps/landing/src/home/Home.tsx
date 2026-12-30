// Board: design/landing/boards/Home.dc.html (+ .phone). The public preview uses the same palettes as Play.
import '@fontsource-variable/geist';
import '@fontsource/unbounded/600.css';
import '@fontsource/unbounded/700.css';
import { SiteHeader } from '../SiteHeader';
import { SkinAnnouncement } from '../Skins';
import { SiteFooter } from '../SiteFooter';
import { Ask, Badges, Champions, Compete, DailyQuests, Library, Rank } from './Features';
import { Hero } from './Hero';

export default function Home() {
  return (
    <div className="game min-h-dvh">
      <SiteHeader page="home" />
      <SkinAnnouncement />

      <main id="top">
        <Hero />
        <Ask />
        <DailyQuests />
        <Champions />
        <Compete />
        <Rank />
        <Badges />
        <Library />
      </main>

      <SiteFooter tone="game" />
    </div>
  );
}

