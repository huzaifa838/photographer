import type { Metadata } from "next";
import { AuthProvider } from "@/components/auth-provider";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const themeBootstrap = `const key="stillframe-theme";let saved=null;try{saved=localStorage.getItem(key)}catch{}const theme=saved==="light"||saved==="dark"||saved==="hacker"?saved:matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";document.documentElement.dataset.theme=theme;`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Stillframe — A community for photography",
    template: "%s | Stillframe",
  },
  description:
    "Discover photographs from independent photographers and share the moments that move you.",
  applicationName: "Stillframe",
  openGraph: {
    type: "website",
    siteName: "Stillframe",
    title: "Stillframe — A community for photography",
    description:
      "Discover photographs from independent photographers and share the moments that move you.",
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body className="min-h-full">
        <ThemeProvider>
          <AuthProvider>
            <SiteHeader />
            <main className="site-main">{children}</main>
            <SiteFooter />
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
