"use client";

import { useFormState, useFormStatus } from "react-dom";

import { uploadTimetable, type ActionResult } from "@/app/actions";

const initialState: ActionResult = { ok: false, message: "" };

const SAMPLE = `course_code,title,day,start,end,location
CS101,Intro to Computing,Mon,09:00,09:50,LT-1
MA201,Linear Algebra,Mon,11:00,11:50,LT-3
BIOL202,Cell Biology Lab,Mon,14:00,15:30,Lab-2`;

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded bg-orange-600 px-4 py-2 font-medium text-white hover:bg-orange-700 disabled:bg-stone-300"
    >
      {pending ? "Importing…" : "Import timetable"}
    </button>
  );
}

export function TimetableUpload() {
  const [state, formAction] = useFormState(uploadTimetable, initialState);

  return (
    <form action={formAction} className="space-y-4 rounded-lg border border-stone-200 bg-white p-4">
      <div>
        <label htmlFor="file" className="block text-sm font-medium">
          Timetable CSV
        </label>
        <input
          id="file"
          name="file"
          type="file"
          accept=".csv,text/csv"
          className="mt-1 block w-full text-sm"
        />
      </div>
      <div>
        <label htmlFor="csv" className="block text-sm font-medium">
          …or paste rows
        </label>
        <textarea
          id="csv"
          name="csv"
          rows={6}
          placeholder={SAMPLE}
          className="mt-1 w-full rounded border border-stone-300 p-2 font-mono text-xs"
        />
        <p className="mt-1 text-xs text-stone-500">
          Columns: course_code, title, day, start, end, location. Times accept 09:00, 9.00 or 9:00 AM.
        </p>
      </div>
      {state.message && (
        <p className={`rounded p-2 text-sm ${state.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
          {state.message}
        </p>
      )}
      <SubmitButton />
    </form>
  );
}
