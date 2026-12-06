import { formatStoryText } from "./interpolation";
import type { EvaluationProfile, EvaluationTier, Variables } from "./types";

export interface ResolvedEvaluation {
  profileId: string;
  profileTitle: string;
  scoreKey: string;
  score: number;
  maxScore?: number;
  tier: EvaluationTier | null;
  grade: string;
  title: string;
  summary: string;
  target?: string;
}

export function resolveEvaluation(
  profile: EvaluationProfile,
  variables: Variables,
): ResolvedEvaluation {
  const raw = Number(variables[profile.scoreKey] ?? 0);
  const score = Number.isFinite(raw) ? raw : 0;
  const evalVars: Variables = {
    ...variables,
    [profile.scoreKey]: score,
    score,
  };
  const tier =
    profile.tiers.find(
      (t) =>
        (t.minScore === undefined || score >= t.minScore) &&
        (t.maxScore === undefined || score <= t.maxScore),
    ) ?? null;

  return {
    profileId: profile.id,
    profileTitle: formatStoryText(profile.title, evalVars),
    scoreKey: profile.scoreKey,
    score,
    maxScore: profile.maxScore,
    tier,
    grade: tier ? formatStoryText(tier.grade, evalVars) : "",
    title: tier ? formatStoryText(tier.title, evalVars) : "",
    summary: tier ? formatStoryText(tier.summary, evalVars) : "",
    target: tier?.target,
  };
}
