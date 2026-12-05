import type { Article } from "@/types";

type StoryNotesProps = Pick<
  Article,
  "verifiedDate" | "verifiedNote" | "priceCheck" | "honestVerdict"
>;

export function StoryNotes({
  verifiedDate,
  verifiedNote,
  priceCheck,
  honestVerdict,
}: StoryNotesProps) {
  const notes = [
    { label: "Prices", text: priceCheck },
    { label: "Highlights", text: honestVerdict?.theGood },
    { label: "What to expect", text: honestVerdict?.theCatch },
    { label: "Local advice", text: honestVerdict?.proTip },
  ].filter(({ text }) => text?.trim());

  if (!verifiedDate && !verifiedNote && !notes.length) return null;

  return (
    <aside aria-label="Story notes" className="mb-8 border-l-4 border-accent pl-4 sm:pl-6">
      {(verifiedDate || verifiedNote) && (
        <div className="py-2 text-sm leading-relaxed text-muted-foreground">
          <p className="font-semibold text-foreground">
            {verifiedDate ? `Details checked · ${verifiedDate}` : "How we checked"}
          </p>
          {verifiedNote && <p className="mt-1">{verifiedNote}</p>}
        </div>
      )}
      {notes.length > 0 && (
        <dl className="divide-y divide-border">
          {notes.map(({ label, text }) => (
            <div key={label} className="grid gap-1 py-3 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-4">
              <dt className="text-sm font-semibold text-foreground">{label}</dt>
              <dd className="text-sm leading-relaxed text-foreground/85">{text}</dd>
            </div>
          ))}
        </dl>
      )}
    </aside>
  );
}
