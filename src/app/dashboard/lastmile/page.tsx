import type { Metadata } from "next";
import "./lastmile.css";
import { LastmileApp } from "@/components/lastmile/LastmileApp";
import { DEMO_DISCLAIMER } from "@/lib/lastmile/types";
import { BAKED_DOMAIN } from "@/lib/site-url";

export const metadata: Metadata = {
  metadataBase: new URL(`https://${BAKED_DOMAIN}`),
  title: "Retail E-commerce & Last-Mile Operations Control Centre | Vaibhav Balan",
  description:
    "Project 7 — a live last-mile delivery operations control centre over a simulated 10,000+ order grocery dataset: order management, dispatch control centre, hub & rider analytics, SLA exception monitoring and visual analytics. Every KPI is computed server-side by typed API routes over the seeded simulated dataset.",
  alternates: {
    canonical: "/dashboard/lastmile",
  },
  openGraph: {
    title: "Retail E-commerce & Last-Mile Operations Control Centre | Vaibhav Balan",
    description:
      "Live last-mile operations demo: order-to-doorstep tracking, rider dispatch, hub & rider scorecards and SLA anomaly monitoring over a simulated 10,000+ order dataset.",
    url: "/dashboard/lastmile",
    siteName: "Vaibhav Balan Portfolio",
    type: "website",
    images: [
      {
        url: "/og-lastmile.png",
        width: 1200,
        height: 630,
        alt: "Last-Mile Operations Control Centre — live demo dashboard",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Retail E-commerce & Last-Mile Operations Control Centre | Vaibhav Balan",
    description:
      "Live last-mile operations demo: order-to-doorstep tracking, rider dispatch, hub & rider scorecards and SLA anomaly monitoring over a simulated 10,000+ order dataset.",
    images: ["/og-lastmile.png"],
  },
  robots: { index: true, follow: true },
};

/**
 * Project 7 — Retail E-commerce & Last-Mile Operations Control Centre.
 * A standalone interactive dashboard route within the portfolio.
 */
export default function LastmileDashboardPage() {
  return (
    <>
      <noscript>
        <p style={{ padding: 24 }}>{DEMO_DISCLAIMER} This dashboard requires JavaScript.</p>
      </noscript>
      <LastmileApp />
    </>
  );
}
