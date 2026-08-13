import type { Metadata } from "next";
import Link from "next/link";

import { prisma } from "@/lib/db";
import { getCurrentStudent } from "@/lib/session";

import { selectStudent } from "./actions";
import "./globals.css";

export const metadata: Metadata = {
  title: "QuickBite",
  description: "Campus canteen ordering that follows your class schedule",
};

const NAV = [
  { href: "/", label: "Order" },
  { href: "/deals", label: "Rescue deals" },
  { href: "/timetable", label: "My timetable" },
  { href: "/staff", label: "Kitchen" },
];

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [students, current] = await Promise.all([
    prisma.student.findMany({ orderBy: { createdAt: "asc" } }),
    getCurrentStudent(),
  ]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-stone-50 text-stone-900 antialiased">
        <header className="border-b border-stone-200 bg-white">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-6 py-4">
            <Link href="/" className="text-xl font-semibold tracking-tight">
              Quick<span className="text-orange-600">Bite</span>
            </Link>
            <nav className="flex flex-wrap gap-4 text-sm">
              {NAV.map((link) => (
                <Link key={link.href} href={link.href} className="text-stone-600 hover:text-orange-600">
                  {link.label}
                </Link>
              ))}
            </nav>
            {students.length > 0 && (
              <form action={selectStudent} className="ml-auto flex items-center gap-2 text-sm">
                <label htmlFor="studentId" className="text-stone-500">
                  Signed in as
                </label>
                <select
                  id="studentId"
                  name="studentId"
                  defaultValue={current?.id}
                  className="rounded border border-stone-300 px-2 py-1"
                >
                  {students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.name}
                    </option>
                  ))}
                </select>
                <button type="submit" className="rounded bg-stone-900 px-3 py-1 text-white hover:bg-stone-700">
                  Switch
                </button>
              </form>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
