"use client";

import Link from "next/link";
import { useCallback, useId, useRef, useState, type FormEvent } from "react";
import { LockedState } from "@/components/feedback";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { useAppState, useRepositoryQuery } from "@/features/app-state/app-state-provider";
import { ChangePassword } from "@/features/members/components/change-password";
import { ProfileImageUpload } from "@/features/members/components/profile-image-upload";
import { MyViewNavigation } from "@/features/members/components/my-view-navigation";
import { QueryError, QueryLoading } from "@/features/programs/views/query-state";
import { RepositoryError, type OARepository } from "@/lib/repositories";
import type { UpdateProfileInput, User } from "@/types";

function profileFields(user: User): UpdateProfileInput {
  return {
    givenName: user.givenName ?? user.name,
    familyName: user.familyName ?? "",
    bio: user.bio ?? "",
    socialId: user.socialId ?? "",
  };
}

function ProfileForm({ user }: { user: User }) {
  const { repository } = useAppState();
  const id = useId();
  const givenNameRef = useRef<HTMLInputElement>(null);
  const saveInFlight = useRef(false);
  const [fields, setFields] = useState(() => profileFields(user));
  const [givenNameError, setGivenNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null);

  function edit(field: keyof UpdateProfileInput, value: string) {
    setFields((current) => ({ ...current, [field]: value }));
    setFeedback(null);
    if (field === "givenName") setGivenNameError(null);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveInFlight.current) return;
    if (!fields.givenName.trim()) {
      setGivenNameError("이름을 입력해 주세요.");
      givenNameRef.current?.focus();
      return;
    }

    saveInFlight.current = true;
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await repository.updateProfile(user.id, fields);
      setFields(profileFields(updated));
      setFeedback({ text: "프로필을 저장했습니다." });
    } catch (reason) {
      const message = reason instanceof RepositoryError && reason.code === "VALIDATION"
        ? reason.message
        : "프로필을 저장하지 못했습니다. 다시 시도해 주세요.";
      setFeedback({ text: message, error: true });
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <>
      <div className="oa-profile-editor__identity">
        <ProfileImageUpload user={user} />
      </div>
      <form className="oa-profile-form" onSubmit={(event) => void save(event)} noValidate>
        <fieldset className="oa-fieldset oa-field-stack" disabled={saving}>
          <legend className="oa-visually-hidden">프로필 정보</legend>
          <div className="oa-field-grid oa-profile-name-fields">
            <div className="oa-field">
              <label htmlFor={`${id}-given-name`}>이름</label>
              <input
                aria-describedby={givenNameError ? `${id}-given-name-error` : undefined}
                aria-invalid={givenNameError ? true : undefined}
                autoComplete="given-name"
                id={`${id}-given-name`}
                maxLength={80}
                name="givenName"
                onChange={(event) => edit("givenName", event.target.value)}
                ref={givenNameRef}
                required
                value={fields.givenName}
              />
              {givenNameError ? <p className="oa-field-error" id={`${id}-given-name-error`} role="alert">{givenNameError}</p> : null}
            </div>
            <div className="oa-field">
              <label htmlFor={`${id}-family-name`}>성 <span className="oa-muted">선택</span></label>
              <input
                autoComplete="family-name"
                id={`${id}-family-name`}
                maxLength={80}
                name="familyName"
                onChange={(event) => edit("familyName", event.target.value)}
                value={fields.familyName}
              />
            </div>
          </div>
          <div className="oa-field">
            <label htmlFor={`${id}-bio`}>소개 <span className="oa-muted">선택</span></label>
            <textarea
              id={`${id}-bio`}
              maxLength={500}
              name="bio"
              onChange={(event) => edit("bio", event.target.value)}
              rows={4}
              value={fields.bio}
            />
          </div>
          <div className="oa-field">
            <label htmlFor={`${id}-social-id`}>소셜 ID <span className="oa-muted">선택</span></label>
            <input
              aria-describedby={`${id}-social-help`}
              autoCapitalize="none"
              autoComplete="off"
              id={`${id}-social-id`}
              maxLength={80}
              name="socialId"
              onChange={(event) => edit("socialId", event.target.value)}
              spellCheck={false}
              value={fields.socialId}
            />
            <p className="oa-field-help" id={`${id}-social-help`}>소셜 계정에서 사용하는 ID를 입력해 주세요.</p>
          </div>
        </fieldset>
        <p className="oa-profile-editor__feedback oa-field-help" role="status">
          {saving ? "프로필을 저장하고 있습니다." : feedback?.error ? null : feedback?.text}
        </p>
        {feedback?.error ? <p className="oa-field-error" role="alert">{feedback.text}</p> : null}
        <div className="oa-form-actions oa-form-actions--single">
          <button className="oa-primary-button" type="submit" disabled={saving}>프로필 저장</button>
        </div>
      </form>
    </>
  );
}

function ProfileContent({ userId }: { userId: string }) {
  const query = useCallback((repo: OARepository) => repo.getUserById(userId), [userId]);
  const { data: user, loading, error, reload } = useRepositoryQuery(query, [userId]);

  if (loading) return <QueryLoading label="프로필을 불러오는 중입니다." />;
  if (error || !user) return <QueryError message="프로필 정보를 확인할 수 없습니다." onRetry={reload} />;
  return (
    <>
      <ProfileForm user={user} />
      <ChangePassword />
    </>
  );
}

export function MyProfileEditor() {
  const { currentUserId, sessionLoading } = useAppState();

  return (
    <main className="oa-page oa-page--narrow oa-page--my-profile">
      <header className="oa-page-head oa-page-head--compact">
        <div className="oa-page-head__row">
          <h1 className="oa-page-title oa-page-title--system">프로필</h1>
          {!sessionLoading && currentUserId ? (
            <SignOutButton className="oa-pressable min-h-11 min-w-11 shrink-0 self-start text-sm font-semibold underline underline-offset-4">
              로그아웃
            </SignOutButton>
          ) : null}
        </div>
        <MyViewNavigation view="profile" />
      </header>
      {sessionLoading ? (
        <QueryLoading label="프로필을 불러오는 중입니다." />
      ) : currentUserId ? (
        <ProfileContent key={currentUserId} userId={currentUserId} />
      ) : (
        <LockedState
          title="LOGIN REQUIRED"
          description="로그인하면 내 프로필을 수정할 수 있습니다."
          action={<Link className="oa-label" href="/login">LOGIN →</Link>}
        />
      )}
    </main>
  );
}
