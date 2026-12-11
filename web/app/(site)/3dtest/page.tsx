import type { Metadata } from "next";
import { BlockupScene } from "@/components/blockup/BlockupScene";

export const metadata: Metadata = {
  title: "3D test",
  description: "Real-time test of the blockup 3D scene.",
  robots: { index: false, follow: false }
};

export default function ThreeDTestPage() {
  return <BlockupScene />;
}
