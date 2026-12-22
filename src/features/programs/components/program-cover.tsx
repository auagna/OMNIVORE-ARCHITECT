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

export function ProgramCover({ program, variant }: {
  program: Program;
  variant: "feature" | "row" | "detail";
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
          sizes={variant === "row" ? "104px" : variant === "feature" ? "160px" : "(max-width: 800px) 100vw, 728px"}
          loading={variant === "row" ? "lazy" : "eager"}
        />
      ) : <OAMiniLogo />}
      {variant === "row" ? <span className="oa-cover-label">{formatProgramKind(program, "short")}</span> : null}
    </div>
  );
}
