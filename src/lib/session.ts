import { cookies } from "next/headers";

import { prisma } from "@/lib/db";

export const STUDENT_COOKIE = "quickbite_student";

/** Resolves the signed-in student from the cookie, falling back to the first seeded student. */
export async function getCurrentStudent() {
  const cookieStudentId = cookies().get(STUDENT_COOKIE)?.value;
  if (cookieStudentId) {
    const student = await prisma.student.findUnique({ where: { id: cookieStudentId } });
    if (student) return student;
  }
  return prisma.student.findFirst({ orderBy: { createdAt: "asc" } });
}
