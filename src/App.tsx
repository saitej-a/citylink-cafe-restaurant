import { useCallback, useState } from 'react';
import { LanguageProvider, useLanguage } from '@/i18n';
import { AtmosphereProvider } from '@/context/AtmosphereContext';
import { TableShortlistProvider } from '@/context/TableShortlistContext';
import { SmoothScrollProvider } from '@/components/providers/SmoothScrollProvider';
import { EditorialHeader } from '@/components/layout/EditorialHeader';
import { Footer } from '@/components/layout/Footer';
import { CustomCursor } from '@/components/ui/CustomCursor';
import { Preloader } from '@/components/ui/Preloader';
import { BackgroundShowcaseCanvas } from '@/components/three/BackgroundShowcaseCanvas';
import { HeroSection } from '@/components/sections/HeroSection';
import { AtmosphereStory } from '@/components/sections/AtmosphereStory';
import { MenuSection } from '@/components/sections/MenuSection';
import { SpaceGallery } from '@/components/sections/SpaceGallery';
import { GuestNotes } from '@/components/sections/GuestNotes';
import { VisitAndBook } from '@/components/sections/VisitAndBook';
import { ReservationDrawer } from '@/components/sections/ReservationDrawer';

function CityLinkExperience() {
  const { t } = useLanguage();
  const [reservationOpen, setReservationOpen] = useState(false);

  const openReservation = useCallback(() => setReservationOpen(true), []);
  const closeReservation = useCallback(() => setReservationOpen(false), []);

  return (
    <div id="top" className="relative min-h-screen text-[var(--ink-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[110] focus:rounded-full focus:bg-[var(--ink-primary)] focus:px-4 focus:py-2 focus:text-xs focus:text-[var(--bg-primary)]"
      >
        {t.common.skipToContent}
      </a>

      <BackgroundShowcaseCanvas />
      <div className="film-grain" aria-hidden="true" />
      <CustomCursor />
      <Preloader />
      <EditorialHeader onReserveClick={openReservation} />

      <main id="main-content" className="relative z-10 pt-[72px]">
        <HeroSection onReserveClick={openReservation} />
        <AtmosphereStory />
        <MenuSection onCarryToBooking={openReservation} />
        <SpaceGallery />
        <GuestNotes />
        <VisitAndBook onOpenReservation={openReservation} />
      </main>

      <div className="relative z-10 bg-[var(--bg-primary)]/78 backdrop-blur-[2px]">
        <Footer />
      </div>

      <ReservationDrawer open={reservationOpen} onClose={closeReservation} />
    </div>
  );
}

export function App() {
  return (
    <LanguageProvider>
      <AtmosphereProvider>
        <TableShortlistProvider>
          <SmoothScrollProvider>
            <CityLinkExperience />
          </SmoothScrollProvider>
        </TableShortlistProvider>
      </AtmosphereProvider>
    </LanguageProvider>
  );
}

export default App;
