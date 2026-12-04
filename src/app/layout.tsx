import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import Link from "next/link";
import { Suspense } from "react";
import { UserNav } from "@/components/user-nav";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClearPath Review",
  description:
    "Marketing compliance review for ClearPath Financial (fictional): AI pre-screen, risk-based routing, human decisions.",
};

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
              <Suspense fallback={<div className="ml-auto h-8 w-44" />}>
                <UserNav />
              </Suspense>
            </div>
          </header>
          <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-6 py-8">
            {children}
          </main>
          <footer className="text-muted-foreground mx-auto w-full max-w-6xl px-6 py-6 text-xs">
            ClearPath Financial, its partners and people are fictional. The pre-screen flags likely
            issues for a human reviewer; nothing here is legal advice.
          </footer>
          <Toaster />
        </TooltipProvider>
      </body>
    </html>
  );
}
