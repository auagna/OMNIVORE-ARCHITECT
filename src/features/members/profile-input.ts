import { RepositoryError } from "@/lib/repositories/contracts";
import type { UpdateProfileInput } from "@/types";

export const PROFILE_NAME_LIMIT = 80;
export const PROFILE_BIO_LIMIT = 500;
export const PROFILE_SOCIAL_LIMIT = 80;

export function normalizeProfileInput(input: UpdateProfileInput) {
  const givenName = input.givenName.trim();
  const familyName = input.familyName.trim() || null;
  const bio = input.bio.trim() || null;
  const socialId = input.socialId.trim() || null;

  if (!givenName) throw new RepositoryError("VALIDATION", "이름을 입력해 주세요.");
  if (givenName.length > PROFILE_NAME_LIMIT || (familyName?.length ?? 0) > PROFILE_NAME_LIMIT) {
    throw new RepositoryError("VALIDATION", "이름과 성은 각각 80자 이하로 입력해 주세요.");
  }
  if ((bio?.length ?? 0) > PROFILE_BIO_LIMIT) throw new RepositoryError("VALIDATION", "소개는 500자 이하로 입력해 주세요.");
  if ((socialId?.length ?? 0) > PROFILE_SOCIAL_LIMIT) throw new RepositoryError("VALIDATION", "소셜 아이디는 80자 이하로 입력해 주세요.");

  return { givenName, familyName, bio, socialId };
}
