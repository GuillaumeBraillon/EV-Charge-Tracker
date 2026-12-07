/** Montant sans signe, sans décimales s'il est entier, sinon avec 2 décimales. */
export const formatMoney = (val: number) => {
  const absVal = Math.abs(val);
  return absVal % 1 === 0 ? absVal.toFixed(0) : absVal.toFixed(2);
};
