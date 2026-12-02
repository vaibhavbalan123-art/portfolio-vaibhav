import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { BAKED_DOMAIN } from "@/lib/site-url";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(`https://${BAKED_DOMAIN}`),
  title: "Vaibhav Balan | Data Analyst | MIS Analyst | Logistics Operations Analyst",
  description:
    "Early-career Data Analyst and MIS professional specializing in logistics and operations analytics — SQL, Excel, Python and Power BI. Seven end-to-end builds: five interactive dashboards, a six-module MIS Control Tower over a 90-day simulated India logistics dataset, and a live Last-Mile Operations Control Centre.",
  keywords: [
    "Vaibhav Balan",
    "Data Analyst",
    "MIS Analyst",
    "MIS Executive",
    "Logistics Analyst",
    "Operations Analyst",
    "Reporting Analyst",
    "Logistics Analytics",
    "BI Analyst",
    "SQL",
    "Power BI",
    "Python",
    "Excel",
  ],
  authors: [{ name: "Vaibhav Balan" }],
  icons: {
    icon: "/icon.svg",
    apple: "/icon-192.png",
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Vaibhav Balan | Data Analyst | MIS Analyst | Logistics Operations Analyst",
    description:
      "Seven end-to-end analytics builds: five interactive dashboards, a six-module MIS Control Tower and a live Last-Mile Operations Control Centre, all on clearly labeled simulated demo data.",
    url: "/",
    siteName: "Vaibhav Balan Portfolio",
    type: "website",
    images: [
      {
        // Single OG image shared with the prebuilt homepage mirror
        // (public/index-mirror.html uses the same file).
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Vaibhav Balan — Data Analyst | MIS Analyst | Logistics Operations Analyst",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Vaibhav Balan | Data Analyst | MIS Analyst | Logistics Operations Analyst",
    description:
      "Seven end-to-end analytics builds: five interactive dashboards, a six-module MIS Control Tower and a live Last-Mile Operations Control Centre.",
    images: ["/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
