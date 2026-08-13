import { TimetableUpload } from "@/components/TimetableUpload";
import { prisma } from "@/lib/db";
import { getCurrentStudent } from "@/lib/session";
import { DAY_LABELS, findBreaks, formatMinutes } from "@/lib/timetable";

export const dynamic = "force-dynamic";

export default async function TimetablePage() {
  const student = await getCurrentStudent();
  if (!student) return <p>No students found. Run `npm run db:seed` to load demo data.</p>;

  const classes = await prisma.classSession.findMany({
    where: { studentId: student.id },
    orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }],
  });

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold">My timetable</h1>
          <p className="mt-1 text-stone-600">
            QuickBite reads the gaps between your classes and only offers pickup slots the kitchen can hit
            before your next lecture starts.
          </p>
        </div>
        <TimetableUpload />
      </section>

      <section className="space-y-4">
        {[1, 2, 3, 4, 5, 6, 7].map((day) => {
          const dayClasses = classes.filter((c) => c.dayOfWeek === day);
          if (dayClasses.length === 0) return null;
          const breaks = findBreaks(dayClasses, day);
          return (
            <div key={day} className="rounded-lg border border-stone-200 bg-white p-4">
              <h2 className="font-semibold">{DAY_LABELS[day]}</h2>
              <ul className="mt-2 space-y-1 text-sm">
                {dayClasses.map((session) => (
                  <li key={session.id} className="flex justify-between gap-4">
                    <span>
                      <strong>{session.courseCode}</strong> {session.title}
                    </span>
                    <span className="text-stone-500">
                      {formatMinutes(session.startMinute)}–{formatMinutes(session.endMinute)}
                      {session.location ? ` · ${session.location}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
              {breaks.length > 0 && (
                <p className="mt-3 text-sm text-emerald-800">
                  Free windows:{" "}
                  {breaks
                    .map((gap) => `${formatMinutes(gap.startMinute)}–${formatMinutes(gap.endMinute)}`)
                    .join(", ")}
                </p>
              )}
            </div>
          );
        })}
        {classes.length === 0 && (
          <p className="rounded-lg border border-dashed border-stone-300 p-6 text-center text-stone-500">
            No classes imported yet.
          </p>
        )}
      </section>
    </div>
  );
}
