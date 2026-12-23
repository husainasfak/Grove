import type { Metadata } from "next";
import { Mona_Sans, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";

const space = Space_Grotesk({ variable: "--font-space", subsets: ["latin"] });
const mona = Mona_Sans({ variable: "--font-mona", subsets: ["latin"] });

export const metadata: Metadata = { title: "Grove — notes that grow together", description: "A collaborative, nested-folder note app." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${space.variable} ${mona.variable}`}>
      <body>
        <TooltipProvider delayDuration={300}>{children}</TooltipProvider>
        <Toaster position="bottom-center" />
      </body>
    </html>
  );
}
