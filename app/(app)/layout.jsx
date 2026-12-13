import "../globals.css";
import { Suspense } from "react";
import { geist, notoSansSC, notoSerifSC } from "@/app/fonts";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { MotionProvider } from "@/components/MotionProvider";
import { ThemeScript, ThemeSync } from "@/components/ThemeProvider";
import { PwaRegistration } from "@/components/PwaRegistration";

export const metadata = {
  applicationName: "NextTV",
  title: "NextTV - 影视无限",
  description: "NextTV 影视播放平台",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    title: "NextTV",
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
};

// viewportFit: cover 让页面延伸到刘海/底部手势条区域，配合 env(safe-area-inset-*) 留白
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f5f4f0",
  colorScheme: "light dark",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className={`${geist.variable} ${notoSansSC.variable} ${notoSerifSC.variable} antialiased`}
      data-scroll-behavior="smooth"
    >
      <head>
        <ThemeScript />
      </head>
      <body className="bg-background-light text-ink min-h-dvh flex flex-col pb-mobile-nav selection:bg-primary selection:text-on-primary">
        <ThemeSync />
        <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-[100] focus:rounded-lg focus:bg-surface-light focus:px-4 focus:py-3 focus:shadow-card">
          跳到主要内容
        </a>
        <MotionProvider>
          <Suspense fallback={<div className="h-16 shrink-0" />}>
            <Navbar />
          </Suspense>
          <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col items-center w-full px-4 sm:px-6 xl:px-8 pb-10 outline-none">
            {children}
          </main>
          <Footer />
        </MotionProvider>
        <PwaRegistration />
      </body>
    </html>
  );
}
