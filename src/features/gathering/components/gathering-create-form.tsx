"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  cloneElement,
  isValidElement,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useAppState, useRepositoryQuery } from "@/features/app-state/app-state-provider";
import { ErrorState, LoadingState, LockedState } from "@/components/feedback";
import {
  EMPTY_GATHERING_FORM,
  gatheringProgramToForm,
  validateGatheringForm,
  type GatheringFormValues,
} from "@/features/gathering/model";
import { getProgramCapabilities } from "@/features/programs/domain";
import { formatLongDate, formatMoney, formatTime, formatTimeRange } from "@/lib/format";
import { canSubmitGatheringProposal } from "@/lib/permissions/program";
import type { CreateGatheringInput } from "@/types";

const STEPS = ["기본 정보", "일정과 장소", "참가 인원", "비용", "모임 설명", "미리보기"] as const;

const CATEGORIES = [
  ["CASUAL", "CASUAL"],
  ["WORKSHOP", "WORKSHOP"],
  ["FIELD_TRIP", "FIELD TRIP"],
  ["EXHIBITION", "EXHIBITION"],
  ["STUDY", "STUDY"],
  ["DINING", "DINING"],
  ["OTHER", "OTHER"],
] as const;

type FieldErrors = Partial<Record<keyof GatheringFormValues, string>>;

function Field({
  id,
  label,
  error,
  help,
  optional,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  help?: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  const errorId = `${id}-error`;
  const helpId = `${id}-help`;
  const describedBy = [help ? helpId : null, error ? errorId : null].filter(Boolean).join(" ");
  const control = isValidElement<Record<string, unknown>>(children)
    ? cloneElement(children, {
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
      })
    : children;
  return (
    <div className="oa-field">
      <label htmlFor={id}>
        {label}{optional ? <span className="oa-field-optional" aria-hidden="true">선택</span> : null}
      </label>
      {control}
      {help ? <p className="oa-field-help" id={helpId}>{help}</p> : null}
      {error ? <p className="oa-field-error" id={errorId} role="alert">{error}</p> : null}
    </div>
  );
}

function stepForField(field: string): number {
  if (["title", "category"].includes(field)) return 0;
  if (["date", "startTime", "endTime", "place", "meetingPoint", "mapUrl"].includes(field)) return 1;
  if (["capacity", "recruitmentDeadline", "waitlistEnabled"].includes(field)) return 2;
  if (["costType", "estimatedPrice", "purchaseUrl", "purchaseNote", "participationFee", "feeIncludes", "paymentInfo", "paymentDeadline", "cancellationPolicy"].includes(field)) return 3;
  return 4;
}

function OptionalFields({
  label,
  initiallyOpen,
  children,
}: {
  label: string;
  initiallyOpen: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <details className="oa-proposal-options" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{label} <span className="oa-muted">OPTIONAL</span></summary>
      <div className="oa-field-stack">{children}</div>
    </details>
  );
}

function Preview({
  proposal,
  hostName,
  confirmedCount,
  needsReview,
}: {
  proposal: CreateGatheringInput;
  hostName: string;
  confirmedCount: number;
  needsReview: boolean;
}) {
  const { cost } = proposal;
  return (
    <div className="oa-preview">
      <div className="oa-preview-frame">
        <p className="oa-overline">GATHERING / {proposal.category.replaceAll("_", " ")}</p>
        <h3 className="oa-preview-title">{proposal.title}</h3>
        <dl className="oa-detail-logistics">
          <div>
            <dt className="oa-overline">WHEN</dt>
            <dd className="oa-detail-date">
              <time dateTime={proposal.startAt}>{formatLongDate(proposal.startAt)}</time>
              <span>{formatTimeRange(proposal.startAt, proposal.endAt)}</span>
            </dd>
          </div>
          <div>
            <dt className="oa-overline">WHERE</dt>
            <dd>
              <span>{proposal.location}</span>
              {proposal.meetingPoint ? <span className="oa-detail-meet">MEET · {proposal.meetingPoint}</span> : null}
              {proposal.mapUrl ? <a className="oa-label" href={proposal.mapUrl} target="_blank" rel="noreferrer">MAP ↗</a> : null}
            </dd>
          </div>
        </dl>
        <dl className="oa-info-grid">
          <div className="oa-info-row">
            <dt>PEOPLE</dt>
            <dd>
              {String(confirmedCount).padStart(2, "0")} / {String(proposal.capacity).padStart(2, "0")}
              {proposal.waitlistEnabled ? <span className="oa-muted"> · 대기 신청 가능</span> : null}
            </dd>
          </div>
          {proposal.recruitmentDeadline ? (
            <div className="oa-info-row">
              <dt>DEADLINE</dt>
              <dd><time dateTime={proposal.recruitmentDeadline}>{formatLongDate(proposal.recruitmentDeadline)} · {formatTime(proposal.recruitmentDeadline)}</time></dd>
            </div>
          ) : null}
          <div className="oa-info-row">
            <dt>{cost.type === "INDIVIDUAL_PURCHASE" ? "TICKET" : "COST"}</dt>
            <dd>
              {cost.type === "FREE" ? "FREE" : null}
              {cost.type === "INDIVIDUAL_PURCHASE" ? (
                <>
                  INDIVIDUAL PURCHASE{cost.estimatedPrice === null ? null : ` · ${formatMoney(cost.estimatedPrice)}`}
                  {cost.purchaseUrl ? <><br /><a href={cost.purchaseUrl} target="_blank" rel="noreferrer">PURCHASE ↗</a></> : null}
                  {cost.purchaseNote ? <><br />{cost.purchaseNote}</> : null}
                </>
              ) : null}
              {cost.type === "HOST_COLLECT" ? (
                <>
                  {formatMoney(cost.participationFee)} · HOST COLLECT
                  {cost.feeIncludes ? <><br />{cost.feeIncludes}</> : null}
                </>
              ) : null}
            </dd>
          </div>
          {cost.type === "HOST_COLLECT" && cost.cancellationPolicy ? (
            <div className="oa-info-row"><dt>CANCELLATION</dt><dd>{cost.cancellationPolicy}</dd></div>
          ) : null}
          <div className="oa-info-row"><dt>HOST</dt><dd>{hostName}</dd></div>
        </dl>
        <div className="oa-description"><h4 className="oa-overline">DESCRIPTION</h4><p>{proposal.description}</p></div>
        {proposal.bringItems ? <div className="oa-description"><h4 className="oa-overline">BRING</h4><p>{proposal.bringItems}</p></div> : null}
        {proposal.notice ? <div className="oa-description"><h4 className="oa-overline">NOTICE</h4><p>{proposal.notice}</p></div> : null}
      </div>
      {needsReview ? <p className="oa-field-help oa-preview-review">제출 후 운영진이 검토합니다. 승인되면 프로그램에 공개됩니다.</p> : null}
    </div>
  );
}

export function GatheringCreateForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { repository, currentUserId, sessionLoading } = useAppState();
  const editProgramId = searchParams.get("edit");
  const proposalQuery = useCallback(
    async (repo: typeof repository) => {
      if (!currentUserId) return { host: null, snapshot: null, approval: null };
      const [host, snapshot, approval, revision] = await Promise.all([
        repo.getUserById(currentUserId),
        editProgramId
          ? repo.getProgramSnapshotById(editProgramId, new Date().toISOString(), currentUserId)
          : Promise.resolve(null),
        editProgramId
          ? repo.getProgramApproval(editProgramId, currentUserId)
          : Promise.resolve(null),
        editProgramId
          ? repo.getGatheringRevision(editProgramId, currentUserId)
          : Promise.resolve(null),
      ]);
      return {
        host,
        snapshot: snapshot && revision
          ? { ...snapshot, program: revision.proposedProgram }
          : snapshot,
        approval,
      };
    },
    [currentUserId, editProgramId],
  );
  const {
    data: proposalData,
    error: proposalError,
    loading: proposalLoading,
    reload: reloadProposal,
  } = useRepositoryQuery(proposalQuery, [currentUserId, editProgramId]);
  const proposalProgram = proposalData?.snapshot?.program;
  const capabilities = proposalProgram && proposalData?.host
    ? getProgramCapabilities({
        user: proposalData.host,
        program: proposalProgram,
        participation: null,
        approval: proposalData.approval,
        record: proposalData.snapshot?.record ?? null,
        participantCounts: proposalData.snapshot?.participantCounts ?? { confirmed: 0 },
      })
    : null;
  const initialValues = useMemo(
    () => proposalProgram?.type === "GATHERING"
      ? gatheringProgramToForm(proposalProgram)
      : EMPTY_GATHERING_FORM,
    [proposalProgram],
  );
  const draftKey = editProgramId ?? "new";
  const [draft, setDraft] = useState<{ key: string; values: GatheringFormValues } | null>(null);
  const values = draft?.key === draftKey ? draft.values : initialValues;
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [preview, setPreview] = useState<CreateGatheringInput | null>(null);
  const submitInFlight = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const stepHeadingId = useId();
  const stepCountId = useId();

  function update<K extends keyof GatheringFormValues>(key: K, value: GatheringFormValues[K]) {
    setDraft((current) => {
      const currentValues = current?.key === draftKey ? current.values : initialValues;
      return { key: draftKey, values: { ...currentValues, [key]: value } };
    });
    setErrors((current) => ({ ...current, [key]: undefined }));
    if (preview) setPreview(null);
  }

  function focusStep(field?: keyof GatheringFormValues) {
    requestAnimationFrame(() => {
      const fieldControl = field ? document.getElementById(field) : null;
      const options = fieldControl?.closest("details");
      if (options) options.open = true;
      (fieldControl ?? headingRef.current)?.focus();
    });
  }

  function goTo(next: number, field?: keyof GatheringFormValues) {
    setStep(next);
    focusStep(field);
  }

  function next() {
    const validation = validateGatheringForm(values);
    const issues = validation.issues.filter(({ field }) => step === 4 || stepForField(field) === step);
    if (issues.length) {
      const firstStep = Math.min(...issues.map(({ field }) => stepForField(field)));
      const firstInvalidField = issues.find(({ field }) => stepForField(field) === firstStep)?.field as keyof GatheringFormValues | undefined;
      const mapped: FieldErrors = {};
      for (const { field, message } of issues) {
        if (field in EMPTY_GATHERING_FORM) mapped[field as keyof GatheringFormValues] = message;
      }
      setErrors(mapped);
      goTo(firstStep, firstInvalidField);
      return;
    }

    setErrors({});
    if (step === 4) {
      if (!validation.success) return;
      setPreview(validation.data);
    }
    goTo(step + 1);
  }

  async function publishOrSave() {
    if (!preview || submitInFlight.current || !currentUserId) return;
    if (!editProgramId && !canSubmitGatheringProposal(proposalData?.host ?? null)) return;
    if (editProgramId && !capabilities?.canEditProgram) return;

    submitInFlight.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      if (!editProgramId) {
        const proposal = await repository.submitGatheringForApproval(
          preview,
          currentUserId,
          new Date().toISOString(),
        );
        router.push(`/my?proposal=${proposal.approval.programId}&status=pending`);
        return;
      }

      if (capabilities?.canSubmitForApproval) {
        const proposal = await repository.resubmitGatheringForApproval(
          editProgramId,
          preview,
          currentUserId,
          new Date().toISOString(),
        );
        router.push(`/my?proposal=${proposal.approval.programId}&status=pending`);
        return;
      }

      await repository.updateGathering(
        editProgramId,
        preview,
        currentUserId,
        new Date().toISOString(),
      );
      const approval = await repository.getProgramApproval(editProgramId, currentUserId);
      if (approval?.status === "PENDING") {
        router.push(`/my?proposal=${editProgramId}&status=pending`);
      } else {
        router.push(`/my/hosting/${editProgramId}?updated=1`);
      }
    } catch (reason) {
      setSubmitError(reason instanceof Error ? reason.message : "Gathering 제안을 제출하지 못했습니다.");
      submitInFlight.current = false;
      setSubmitting(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < 5) next();
  }

  if (!sessionLoading && !currentUserId) {
    return (
      <LockedState
        title="LOGIN REQUIRED"
        description="Gathering은 승인된 Member만 제안할 수 있습니다."
        action={<Link className="oa-label" href="/login">LOGIN →</Link>}
      />
    );
  }

  if (sessionLoading || (proposalLoading && !proposalError)) {
    return <LoadingState label="모임 제안 화면을 불러오는 중입니다." />;
  }

  if (proposalError) {
    return <ErrorState description={proposalError.message} onRetry={reloadProposal} />;
  }

  if (!editProgramId && !canSubmitGatheringProposal(proposalData?.host ?? null)) {
    const isAdmin = proposalData?.host?.status === "ADMIN";
    return (
      <LockedState
        title={isAdmin ? "ADMIN PROGRAMS" : "APPROVAL REQUIRED"}
        description={isAdmin ? "운영진 계정의 프로그램 등록은 관리자 화면에서 진행해 주세요." : "멤버 승인이 완료되면 모임을 제안할 수 있습니다."}
        action={<Link className="oa-label" href={isAdmin ? "/admin" : "/my"}>{isAdmin ? "ADMIN →" : "MY →"}</Link>}
      />
    );
  }

  if (editProgramId && !proposalData?.snapshot) {
    return (
      <ErrorState
        title="PROPOSAL NOT FOUND"
        description="수정할 Proposal을 찾을 수 없습니다."
        action={<Link className="oa-label" href="/my">BACK TO MY →</Link>}
      />
    );
  }

  if (editProgramId && capabilities && !capabilities.canEditProgram) {
    return (
      <LockedState
        title={proposalData?.approval?.status === "PENDING" ? "REVIEW IN PROGRESS" : "EDIT LOCKED"}
        description={proposalData?.approval?.status === "PENDING"
          ? "운영진 검토가 끝난 뒤 다시 수정할 수 있습니다."
          : "현재 상태에서는 이 Gathering을 수정할 수 없습니다."}
        action={<Link className="oa-label" href="/my">BACK TO MY →</Link>}
      />
    );
  }

  return (
    <form className="oa-proposal-form" onSubmit={submit} noValidate>
      {proposalData?.approval?.status === "CHANGES_REQUESTED" ? (
        <div className="oa-flash" role="status">
          <strong>NEEDS REVISION</strong>
          <br />
          {proposalData.approval.reviewComment ?? "운영진 요청을 반영한 뒤 다시 제출해 주세요."}
        </div>
      ) : null}
      {editProgramId && ["APPROVED", "NOT_REQUIRED"].includes(proposalData?.approval?.status ?? "") ? (
        <div className="oa-flash" role="note">
          <strong>EDIT POLICY</strong>
          <br />
          일정·장소·핵심 비용 변경은 재승인되며, 운영 정보 변경은 바로 반영됩니다.
        </div>
      ) : null}
      <div className="oa-proposal-step">
        <h2 ref={headingRef} className="oa-proposal-step__title" id={stepHeadingId} tabIndex={-1} aria-describedby={stepCountId}>
          {STEPS[step]}
        </h2>
        <p className="oa-proposal-step__count oa-overline" id={stepCountId}>
          STEP {step + 1} / {STEPS.length}
        </p>
      </div>
      <ol className="oa-form-progress" aria-label="모임 제안 단계">
        {STEPS.map((label, index) => (
          <li key={label} data-active={index <= step} aria-current={index === step ? "step" : undefined}>
            <span className="oa-visually-hidden">{label}</span>
          </li>
        ))}
      </ol>

      {step === 0 ? (
        <fieldset className="oa-form-section" aria-labelledby={stepHeadingId}>
          <div className="oa-field-stack">
            <Field id="title" label="TITLE" error={errors.title}>
              <input id="title" name="title" value={values.title} onChange={(e) => update("title", e.target.value)} placeholder="예: 성수 건축 산책" required />
            </Field>
            <Field id="category" label="CATEGORY" error={errors.category}>
              <select id="category" name="category" value={values.category} onChange={(e) => update("category", e.target.value as GatheringFormValues["category"])} required>
                <option value="" disabled>SELECT CATEGORY</option>
                {CATEGORIES.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
              </select>
            </Field>
          </div>
        </fieldset>
      ) : null}

      {step === 1 ? (
        <fieldset className="oa-form-section" aria-labelledby={stepHeadingId}>
          <div className="oa-field-stack">
            <div className="oa-proposal-schedule">
              <Field id="date" label="DATE" error={errors.date} help="서울 시간 기준"><input id="date" type="date" value={values.date} onChange={(e) => update("date", e.target.value)} required /></Field>
              <div className="oa-field-grid">
                <Field id="startTime" label="START TIME" error={errors.startTime}><input id="startTime" type="time" value={values.startTime} onChange={(e) => update("startTime", e.target.value)} required /></Field>
                <Field id="endTime" label="END TIME" error={errors.endTime} optional><input id="endTime" type="time" value={values.endTime} onChange={(e) => update("endTime", e.target.value)} /></Field>
              </div>
            </div>
            <Field id="place" label="PLACE" error={errors.place}><input id="place" value={values.place} onChange={(e) => update("place", e.target.value)} placeholder="장소 이름 또는 주소" required /></Field>
            <Field id="meetingPoint" label="MEETING POINT" help="실제 장소와 집결 지점을 분리해 입력합니다."><input id="meetingPoint" value={values.meetingPoint} onChange={(e) => update("meetingPoint", e.target.value)} placeholder="예: 1층 로비" /></Field>
            <OptionalFields label="MAP LINK" initiallyOpen={Boolean(values.mapUrl || errors.mapUrl)}>
              <Field id="mapUrl" label="MAP LINK" error={errors.mapUrl}><input id="mapUrl" type="url" value={values.mapUrl} onChange={(e) => update("mapUrl", e.target.value)} /></Field>
            </OptionalFields>
          </div>
        </fieldset>
      ) : null}

      {step === 2 ? (
        <fieldset className="oa-form-section" aria-labelledby={stepHeadingId}>
          <div className="oa-field-stack">
            <Field id="capacity" label="CAPACITY" error={errors.capacity}><input id="capacity" type="number" min="1" step="1" inputMode="numeric" value={values.capacity} onChange={(e) => update("capacity", e.target.value)} required /></Field>
            <label className="oa-choice oa-choice--waitlist">
              <input type="checkbox" checked={values.waitlistEnabled} onChange={(e) => update("waitlistEnabled", e.target.checked)} />
              <span>WAITLIST</span><small>{values.waitlistEnabled ? "ON" : "OFF"}</small>
            </label>
            <OptionalFields label="REGISTRATION DEADLINE" initiallyOpen={Boolean(values.recruitmentDeadline || errors.recruitmentDeadline)}>
              <Field id="recruitmentDeadline" label="REGISTRATION DEADLINE" error={errors.recruitmentDeadline}><input id="recruitmentDeadline" type="datetime-local" value={values.recruitmentDeadline} onChange={(e) => update("recruitmentDeadline", e.target.value)} /></Field>
            </OptionalFields>
          </div>
        </fieldset>
      ) : null}

      {step === 3 ? (
        <fieldset className="oa-form-section" aria-labelledby={stepHeadingId}>
          <fieldset className="oa-fieldset">
            <legend>COST</legend>
            <div className="oa-choice-grid">
              {(["FREE", "INDIVIDUAL_PURCHASE", "HOST_COLLECT"] as const).map((costType) => (
                <label className="oa-choice" key={costType}>
                  <input type="radio" name="costType" value={costType} checked={values.costType === costType} onChange={() => update("costType", costType)} />
                  <span>{costType.replaceAll("_", " ")}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {values.costType === "INDIVIDUAL_PURCHASE" ? (
            <div className="oa-field-stack oa-section">
              <Field id="estimatedPrice" label="ESTIMATED PRICE" error={errors.estimatedPrice} help="OPTIONAL / KRW"><input id="estimatedPrice" inputMode="numeric" value={values.estimatedPrice} onChange={(e) => update("estimatedPrice", e.target.value)} /></Field>
              <Field id="purchaseUrl" label="PURCHASE URL" error={errors.purchaseUrl} help="OPTIONAL"><input id="purchaseUrl" type="url" value={values.purchaseUrl} onChange={(e) => update("purchaseUrl", e.target.value)} /></Field>
              <Field id="purchaseNote" label="PURCHASE NOTE" help="OPTIONAL"><textarea id="purchaseNote" value={values.purchaseNote} onChange={(e) => update("purchaseNote", e.target.value)} /></Field>
            </div>
          ) : null}

          {values.costType === "HOST_COLLECT" ? (
            <div className="oa-field-stack oa-section">
              <Field id="participationFee" label="PARTICIPATION FEE" error={errors.participationFee} help="KRW"><input id="participationFee" inputMode="numeric" value={values.participationFee} onChange={(e) => update("participationFee", e.target.value)} required /></Field>
              <Field id="feeIncludes" label="FEE INCLUDES" help="OPTIONAL"><input id="feeIncludes" value={values.feeIncludes} onChange={(e) => update("feeIncludes", e.target.value)} /></Field>
              <Field id="paymentInfo" label="PAYMENT INFO" error={errors.paymentInfo}><textarea id="paymentInfo" value={values.paymentInfo} onChange={(e) => update("paymentInfo", e.target.value)} required /></Field>
              <Field id="paymentDeadline" label="PAYMENT DEADLINE" error={errors.paymentDeadline} help="OPTIONAL"><input id="paymentDeadline" type="datetime-local" value={values.paymentDeadline} onChange={(e) => update("paymentDeadline", e.target.value)} /></Field>
              <Field id="cancellationPolicy" label="CANCELLATION POLICY" help="OPTIONAL"><textarea id="cancellationPolicy" value={values.cancellationPolicy} onChange={(e) => update("cancellationPolicy", e.target.value)} /></Field>
            </div>
          ) : null}
        </fieldset>
      ) : null}

      {step === 4 ? (
        <fieldset className="oa-form-section" aria-labelledby={stepHeadingId}>
          <div className="oa-field-stack">
            <Field id="description" label="DESCRIPTION" error={errors.description}><textarea id="description" value={values.description} onChange={(e) => update("description", e.target.value)} placeholder="함께 무엇을 하는지 알려주세요." required /></Field>
            <OptionalFields label="BRING ITEMS / NOTICE" initiallyOpen={Boolean(values.bringItems || values.notice)}>
              <Field id="bringItems" label="BRING ITEMS"><textarea id="bringItems" value={values.bringItems} onChange={(e) => update("bringItems", e.target.value)} /></Field>
              <Field id="notice" label="NOTICE"><textarea id="notice" value={values.notice} onChange={(e) => update("notice", e.target.value)} /></Field>
            </OptionalFields>
          </div>
        </fieldset>
      ) : null}

      {step === 5 && preview ? (
        <Preview
          proposal={preview}
          hostName={proposalData?.snapshot?.host?.name ?? proposalData?.host?.name ?? "CURRENT MEMBER"}
          confirmedCount={proposalData?.snapshot?.participantCounts.confirmed ?? 0}
          needsReview={!editProgramId || Boolean(capabilities?.canSubmitForApproval)}
        />
      ) : null}

      {submitError ? <p className="oa-flash" role="alert">{submitError}</p> : null}
      <div className={`oa-form-actions oa-proposal-actions${step === 0 ? " oa-form-actions--single" : ""}`}>
        {step > 0 ? <button className="oa-secondary-button" type="button" onClick={() => goTo(step - 1)} disabled={submitting}>{step === 5 ? "EDIT" : "BACK"}</button> : null}
        {step < 5 ? <button className="oa-primary-button" type="submit">{step === 4 ? "PREVIEW" : "NEXT"}</button> : null}
        {step === 5 ? (
          <button
            className="oa-primary-button"
            type="button"
            onClick={() => void publishOrSave()}
            disabled={!preview || submitting || !currentUserId}
          >
            {submitting
              ? "SAVING…"
              : !editProgramId
                ? "SUBMIT FOR APPROVAL →"
                : capabilities?.canSubmitForApproval
                  ? proposalData?.approval?.status === "CHANGES_REQUESTED"
                    ? "RESUBMIT FOR APPROVAL →"
                    : "SUBMIT FOR APPROVAL →"
                  : "SAVE CHANGES →"}
          </button>
        ) : null}
      </div>
    </form>
  );
}
