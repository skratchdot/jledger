import { formatAmount, isZero, type Amount } from '@jledger/core';

// Sign describes the displayed quantity. An expense can be positive and a
// refund negative, regardless of which direction is favorable.
export function Money({
  quantity,
  commodity,
  showPlus = false,
}: Amount & { showPlus?: boolean }) {
  const sign = isZero(quantity)
    ? 'zero'
    : quantity.startsWith('-')
      ? 'negative'
      : 'positive';
  return (
    <bdi className="money" data-sign={sign}>
      {showPlus && sign !== 'negative' ? '+' : ''}
      {formatAmount({ quantity, commodity })}
    </bdi>
  );
}
