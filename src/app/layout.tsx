import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/lib/store/AppContext";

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
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Lato:wght@400;700&family=Manrope:wght@600;700&family=Red+Hat+Mono:wght@500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased min-h-screen bg-[#F7F9FB] text-[#191C1E]">
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
