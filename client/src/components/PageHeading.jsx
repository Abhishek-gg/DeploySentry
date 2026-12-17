export default function PageHeading({ eyebrow, title, description, action }) {
  return (
    <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-700">{eyebrow}</p><h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-950 md:text-[28px]">{title}</h2>{description && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{description}</p>}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
