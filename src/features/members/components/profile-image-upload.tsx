"use client";

import { useCallback, useId, useRef, useState, type ChangeEvent } from "react";
import { useAppState, useRepositoryQuery } from "@/features/app-state/app-state-provider";
import { ProfileAvatar } from "@/features/members/profile-avatar";
import { PROFILE_AVATAR_ACCEPT, PROFILE_AVATAR_MAX_SOURCE_BYTES } from "@/features/members/profile-avatar-image";
import { RepositoryError, type OARepository } from "@/lib/repositories";
import type { User } from "@/types";

type UploadStatus = "idle" | "saving" | "saved" | "error";

export function ProfileImageUpload({ user }: { user: Pick<User, "id"> }) {
  const { repository } = useAppState();
  const getImage = useCallback((repo: OARepository) => repo.getProfileImage(user.id), [user.id]);
  const { data: imageUrl, loading: imageLoading, error: imageError } = useRepositoryQuery(getImage, [user.id]);
  const inputId = useId();
  const helpId = `${inputId}-help`;
  const feedbackId = `${inputId}-feedback`;
  const uploading = useRef(false);
  const [status, setStatus] = useState<UploadStatus>("idle");
  const [message, setMessage] = useState("");

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || uploading.current) return;

    uploading.current = true;
    setStatus("saving");
    setMessage("프로필 사진을 저장하고 있습니다.");

    try {
      await repository.updateProfileImage(user.id, file);
      setStatus("saved");
      setMessage("프로필 사진을 저장했습니다.");
    } catch (reason) {
      setStatus("error");
      setMessage(reason instanceof RepositoryError && reason.code === "VALIDATION"
        ? reason.message
        : "프로필 사진을 저장하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      uploading.current = false;
    }
  }

  return (
    <div className="oa-profile-image">
      <ProfileAvatar className="oa-profile-image__avatar" imageUrl={imageUrl} />
      <div className="oa-profile-image__controls">
        <p className="oa-overline">프로필 사진</p>
        <div className="oa-profile-image__actions">
          <input
            accept={PROFILE_AVATAR_ACCEPT}
            aria-describedby={status === "error" ? `${helpId} ${feedbackId}` : helpId}
            aria-invalid={status === "error" ? true : undefined}
            className="oa-profile-image__input oa-visually-hidden"
            disabled={status === "saving"}
            id={inputId}
            onChange={(event) => void upload(event)}
            type="file"
          />
          <label className="oa-profile-image__label oa-label" htmlFor={inputId}>
            {imageUrl ? "사진 변경" : "사진 추가"}
          </label>
        </div>
        <p className="oa-field-help" id={helpId}>JPG, PNG, WebP · 최대 {PROFILE_AVATAR_MAX_SOURCE_BYTES / 1024 / 1024} MB</p>
        <p className="oa-profile-image__feedback oa-field-help" id={feedbackId} role="status">
          {message || (imageLoading ? "프로필 사진을 불러오는 중입니다." : imageError ? "기존 사진을 불러오지 못했습니다." : "")}
        </p>
      </div>
    </div>
  );
}
