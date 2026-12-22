"use client";

import { useState } from "react";
import Image from "next/image";

function AvatarContent({ imageUrl }: { imageUrl?: string | null }) {
  const [failed, setFailed] = useState(false);

  if (imageUrl && !failed) {
    return <Image src={imageUrl} alt="" fill unoptimized onError={() => setFailed(true)} />;
  }

  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5 20a7 7 0 0 1 14 0" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function ProfileAvatar({ imageUrl, className = "" }: { imageUrl?: string | null; className?: string }) {
  return (
    <span className={`oa-profile-avatar ${className}`} aria-hidden="true">
      <AvatarContent key={imageUrl || "placeholder"} imageUrl={imageUrl} />
    </span>
  );
}
