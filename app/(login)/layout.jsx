import "../globals.css";
import { geist, notoSansSC, notoSerifSC } from "@/app/fonts";
import { ThemeScript, ThemeSync } from "@/components/ThemeProvider";
import { PwaRegistration } from "@/components/PwaRegistration";

export const metadata = {
  applicationName: "NextTV",
  title: "NextTV - 影视无限",
  description: "请输入密码以访问 NextTV",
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
      <body className="bg-background-light text-ink min-h-dvh flex flex-col selection:bg-primary selection:text-on-primary">
        <ThemeSync />
        <main className="flex-1 flex flex-col items-center w-full px-4 md:px-8 pb-12">
          {children}
        </main>
        <PwaRegistration />
      </body>
    </html>
  );
}
