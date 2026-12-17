import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Navbar from "@/components/Navbar";
import ViewTransitionGuard from "@/components/ViewTransitionGuard";
import "./globals.css";
import LeaveGuard from "@/components/LeaveGuard";
import { THEME_KEY } from "@/lib/theme";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Sets the page's theme as early as possible (see the <head> below).
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

export const metadata: Metadata = {
  title: "LitterBox",
  description: "Investment action plan",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      // The theme script below adds "dark" to the class before React takes over; this keeps
      // React from flagging that (it covers only <html>'s own attributes).
      suppressHydrationWarning
    >
      <head>
        {/* Light or dark, set before the page paints so it never flashes the other: the choice
            kept in this browser (components/ThemeToggle.tsx), else the device's own setting. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      {/* Browser extensions (Grammarly, for one) add their own attributes to <body> before
          React takes over; suppressHydrationWarning keeps React from flagging those. It
          covers only <body>'s own attributes, so real mismatches in the page still show. */}
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        {/* The navbar is built once, here, and stays in place as the pages change below it
            (app/template.tsx), so it never resets mid-way: its logo's cat keeps her state. */}
        <Navbar />
        {children}
        {/* Leaving a Sandbox test under way, by any link (or closing the tab), asks first. */}
        <LeaveGuard />
        {/* While the tab is hidden, pages change without asking to animate (which would fail). */}
        <ViewTransitionGuard />
      </body>
    </html>
  );
}
