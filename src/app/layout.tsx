import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/client";
import { env } from "@/lib/env";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: `${env.appName} — Turn business problems into proven solutions`, template: `%s · ${env.appName}` },
  description: "An AI-powered business problem-solving and decision-support platform: identify problems, find root causes, choose solutions, implement and measure results.",
  metadataBase: new URL(env.appUrl),
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-white"><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
