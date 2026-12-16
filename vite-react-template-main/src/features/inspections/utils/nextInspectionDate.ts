/** Gleiche Rechnung wie im Backend: ab heute + Intervall in Monaten. */
export const calculateNextInspectionDate = (months: number, from: Date = new Date()) => {
  const next = new Date(from);
  next.setMonth(next.getMonth() + months);
  return next;
};
