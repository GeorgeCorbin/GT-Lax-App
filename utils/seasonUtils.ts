export const formatSeasonLabel = (label: string): string => {
  const match = label.trim().match(/^(\d{4})\s*[-–—]\s*(\d{4})$/);
  if (!match) return label;

  const startYear = Number(match[1]);
  const endYear = Number(match[2]);
  if (endYear !== startYear + 1) return label;

  return `${match[1]}-${match[2].slice(-2)}`;
};
