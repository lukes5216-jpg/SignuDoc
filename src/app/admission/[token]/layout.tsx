import type { Metadata } from "next";
import type { ReactNode } from "react";
import { connection } from "next/server";

import { BrandingProvider } from "@/components/layout/branding-provider";
import { getBranding } from "@/lib/settings";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const branding = await getBranding();

  return {
    robots: { follow: false, index: false },
    title: `Admission form${branding.organizationName ? ` · ${branding.organizationName}` : ""}`,
  };
}

// The admission form carries the School's name and logo.
export default async function AdmissionLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  await connection();

  return (
    <BrandingProvider branding={await getBranding()}>
      {children}
    </BrandingProvider>
  );
}
