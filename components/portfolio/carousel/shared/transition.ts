export const COVER_TRANSITION_SHARE = {
  "project-open": "morph-open",
  "project-close": "morph-close",
  default: "none",
} as const;

export const coverTransitionName = (slug: string) =>
  `project-cover-${slug}`;