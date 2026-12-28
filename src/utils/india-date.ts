/** Today's calendar date in India, whatever time zone the server uses. */
export const todayInIndia = (now = new Date()): Date => {
  const india = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);

  return new Date(india.toISOString().slice(0, 10));
};

/** The financial year (April to March) of a date, for example "26-27". */
export const financialYear = (date: Date): string => {
  const start =
    date.getUTCMonth() >= 3
      ? date.getUTCFullYear()
      : date.getUTCFullYear() - 1;
  const short = (year: number) => String(year % 100).padStart(2, "0");

  return `${short(start)}-${short(start + 1)}`;
};
