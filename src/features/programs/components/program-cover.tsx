import Image from "next/image";
import { OAMiniLogo } from "@/components/oa-mini-logo";
import { formatProgramKind } from "@/lib/format";
import type { Program } from "@/types";

function coverFor(program: Program) {
  if (program.type === "READING") return "reading";
  if (program.type === "TALK") return "talk";
  if (program.detail.category === "WORKSHOP") return "workshop";
  if (program.detail.category === "STUDY") return "reading";
  if (program.detail.category === "EXHIBITION" || program.detail.category === "FIELD_TRIP") return "exhibition";
  return null;
}

export function ProgramCover({ program, variant, label }: {
  program: Program;
  variant: "feature" | "row" | "detail";
  label?: string;
}) {
  const cover = coverFor(program);
  if (!cover && variant === "detail") return null;
  return (
    <div className={`oa-program-cover oa-program-cover--${variant}`}>
      {cover ? (
        <Image
          src={`/covers/${cover}.png`}
          alt=""
          width={1254}
          height={1254}
          sizes={variant === "detail" ? "(max-width: 800px) 100vw, 728px" : "104px"}
          loading={variant === "row" ? "lazy" : "eager"}
        />
      ) : <OAMiniLogo />}
      {variant !== "detail" ? <span className="oa-cover-label">{label ?? formatProgramKind(program, "short")}</span> : null}
    </div>
  );
}
