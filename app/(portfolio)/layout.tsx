// app/(portfolio)/layout.tsx — shell area PORTFOLIO (URL: /).
// Fungsi: membungkus semua halaman publik portfolio. Tanda kurung (…) = route group,
//         jadi TIDAK mengubah URL ("/" tetap "/").
// Isi: ProjectSelectionProvider (state project aktif antar-route) + wrapper flex.
//      Layout ini TIDAK unmount saat navigasi home ⇄ detail, jadi state di dalam
//      provider bertahan dan `name` shared View Transition tetap konsisten.
import { ProjectSelectionProvider } from "@/components/portfolio/project-selection";
import SoundPreloader from "@/components/sound-preloader";
import SoundToggle from "@/components/ui/sound-toggle";
import ThemeCta from "@/components/ui/theme-cta";

export default function PortfolioLayout({ children }: LayoutProps<"/">) {
  return (
    <ProjectSelectionProvider>
      <SoundPreloader />
      <div data-portfolio className="flex flex-1 flex-col">
        {children}
      </div>

      {/* Global chrome: satu instance untuk semua route portfolio, di atas
          modal document (z-100) tapi tidak mengganggu guard klik section. */}
      <div
        data-global-chrome
        data-detail-chrome
        data-menu-dismiss-ignore
        className="fixed top-5 right-5 z-[110] flex items-center gap-1"
      >
        <SoundToggle />
        <ThemeCta />
      </div>
    </ProjectSelectionProvider>
  );
}
