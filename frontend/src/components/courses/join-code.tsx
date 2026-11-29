import { CopyButton } from "@/components/ui/copy-button";
import { joinCodeGroups } from "@/lib/courses";

/** The code students type to ask to join, with a copy button. */
export function JoinCode({ code, size = "md" }: { code: string; size?: "md" | "lg" }) {
  return (
    <div className="flex items-center gap-3">
      <p className={`flex gap-2 font-extrabold tabular-nums tracking-[0.18em] ${size === "lg" ? "text-3xl" : "text-xl"}`}>
        <span className="sr-only">{code}</span>
        {joinCodeGroups(code).map((group, index) => (
          <span key={index} aria-hidden>
            {group}
          </span>
        ))}
      </p>
      <CopyButton value={code} label="Copiar código" />
    </div>
  );
}
