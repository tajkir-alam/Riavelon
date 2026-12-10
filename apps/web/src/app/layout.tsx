import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Toaster } from "sonner";
import { GOOGLE_FONTS_HREF } from "@riavelon/core/design";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Riavelon — your AI creative employee", template: "%s · Riavelon" },
  description: "Social media manager, junior designer and video editor that takes instructions and ships work for your review.",
};

export const viewport: Viewport = { themeColor: "#05060b", colorScheme: "dark" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`dark ${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        { }
        <link rel="stylesheet" href={GOOGLE_FONTS_HREF} />
      </head>
      <body className="min-h-dvh antialiased">
        <div className="aurora-layer" aria-hidden>
          <div className="blob blob-1" />
          <div className="blob blob-2" />
          <div className="blob blob-3" />
          <div className="grid" />
          <div className="grain" />
        </div>
        <div className="relative z-10">{children}</div>
        <Toaster
          theme="dark"
          position="bottom-right"
          toastOptions={{
            classNames: {
              toast: "!bg-[#10121f]/95 !border !border-white/10 !backdrop-blur-xl !text-fg !rounded-xl !shadow-2xl",
              description: "!text-fg-muted",
            },
          }}
        />
      </body>
    </html>
  );
}
