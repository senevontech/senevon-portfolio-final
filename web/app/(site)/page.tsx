import { BlockupHero } from "@/components/hero/BlockupHero";
import { BuildReel } from "@/components/reel/BuildReel";
import { StudioReveal } from "@/components/studio/StudioReveal";
import { DesignShowcase } from "@/components/showcase/DesignShowcase";
import { NumbersSection } from "@/components/numbers/NumbersSection";
import { ContentSections } from "@/components/sections/ContentSections";

export default function HomePage() {
  return (
    <>
      {/* Hero: real-time 3D, a block assembling itself as you scroll (see components/hero/BlockupHero) */}
      <BlockupHero />

      {/* What we build: eight video cards on OLED black (see components/reel) */}
      <BuildReel />

      {/* Senevon Studio: the games brand, in electric lime (see components/studio) */}
      <StudioReveal />

      {/* Design showcase: our best web, UI and product design, 4 x 3 video cards (see components/showcase) */}
      <DesignShowcase />

      {/* Senevon in numbers: oversized orange figures fading in on black (see components/numbers) */}
      <NumbersSection />

      {/* Services, products, process, FAQ, closing call (see components/sections) */}
      <ContentSections />
    </>
  );
}
