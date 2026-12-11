import { Analytics } from "@/components/Analytics";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteModals } from "@/components/SiteModals";
import { SmoothScroll } from "@/components/SmoothScroll";
import { Splash } from "@/components/splash/Splash";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteModals>
      <Splash />
      <SmoothScroll />
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
      <Analytics />
    </SiteModals>
  );
}
