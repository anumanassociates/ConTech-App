import type { Metadata } from "next";
import { Manrope, Lato, Red_Hat_Mono } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/lib/store/AppContext";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  weight: ["600", "700"],
});

const lato = Lato({
  subsets: ["latin"],
  variable: "--font-lato",
  weight: ["400", "700"],
});

const redHatMono = Red_Hat_Mono({
  subsets: ["latin"],
  variable: "--font-red-hat-mono",
  weight: ["500", "600"],
});

export const metadata: Metadata = {
  title: "Anuman App — SiteCheck RFI",
  description: "Construction Request for Inspection (RFI) Management across Web & Field Mobile",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${manrope.variable} ${lato.variable} ${redHatMono.variable}`}>
      <body className="antialiased min-h-screen bg-[#F7F9FB] text-[#191C1E]">
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
