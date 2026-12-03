import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import Link from "next/link";
import { Suspense } from "react";
import { PersonaSwitcher } from "@/components/persona-switcher";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClearPath Review",
  description:
    "Marketing compliance review for ClearPath Financial (fictional): AI pre-screen, risk-based routing, human decisions.",
};

const NAV = [
  { href: "/queue", label: "Review queue" },
  { href: "/submissions", label: "My submissions" },
  { href: "/submit", label: "Submit an ad" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={cn("h-full antialiased", GeistSans.variable, GeistMono.variable)}>
      <body className="bg-muted/30 flex min-h-full flex-col">
        <TooltipProvider>
          <header className="bg-background sticky top-0 z-20 border-b">
            <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-6 px-6">
              <Link href="/" className="flex items-baseline gap-2 font-semibold tracking-tight">
                ClearPath Review
                <span className="text-muted-foreground hidden font-mono text-[11px] font-normal uppercase sm:inline">
                  Compliance
                </span>
              </Link>
              <nav className="flex items-center gap-1 text-sm">
                {NAV.map((n) => (
                  <Link
                    key={n.href}
                    href={n.href}
                    className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-md px-2.5 py-1.5"
                  >
                    {n.label}
                  </Link>
                ))}
              </nav>
              <div className="ml-auto">
                <Suspense fallback={<div className="bg-muted h-8 w-44 animate-pulse rounded-lg" />}>
                  <PersonaSwitcher />
                </Suspense>
              </div>
            </div>
          </header>
          <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-6 py-8">
            {children}
          </main>
          <footer className="text-muted-foreground mx-auto w-full max-w-6xl px-6 py-6 text-xs">
            ClearPath Financial, its partners and personas are fictional. The pre-screen flags
            likely issues for a human reviewer; nothing here is legal advice.
          </footer>
          <Toaster />
        </TooltipProvider>
      </body>
    </html>
  );
}
