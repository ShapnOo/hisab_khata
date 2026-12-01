import type { Metadata } from "next";
import "@fontsource-variable/inter";
import { AppProviders } from "@/components/providers/AppProviders";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hisab Khata — Inventory, Dual-Mode Sales & Baki Ledger",
  description:
    "Secure multi-user inventory, supplier stock-in with proof attachments, single/bulk sales, and customer Baki management.",
};

const themeInitScript = `
try {
  var t = localStorage.getItem("hk_theme");
  var sysDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  var dark = t === "dark" || (t !== "light" && sysDark);
  if (dark) document.documentElement.classList.add("dark");
  var m = document.querySelector('meta[name="color-scheme"]');
  if (m && (t === "light" || t === "dark")) m.setAttribute("content", t);
} catch (e) {}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
