"use client";

import { Brand } from "@/components/layout/brand";

export function AdmissionMessage({
  text,
  title,
}: {
  text: string;
  title: string;
}) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 px-5 py-10">
      <Brand href="#" />
      <section className="panel space-y-3 p-6 sm:p-8">
        <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-(--fg)">
          {title}
        </h1>
        <p className="text-[0.9375rem] leading-6 text-(--secondary)">{text}</p>
      </section>
    </main>
  );
}
