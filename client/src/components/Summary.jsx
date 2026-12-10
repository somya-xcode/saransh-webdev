import { money } from '../utils/format.js'

export function Summary({ totals, children }) {
  const { subtotal, deliveryFee, totalAmount } = totals
  return <aside className="panel"><h2 className="mb-4 text-lg font-semibold">Order summary</h2><dl className="grid gap-3 text-sm"><div className="flex justify-between gap-3"><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div><div className="flex justify-between gap-3"><dt>Delivery</dt><dd>{deliveryFee ? money(deliveryFee) : 'Free'}</dd></div><div className="flex justify-between gap-3 border-t border-line pt-3 text-base font-bold"><dt>Total</dt><dd>{money(totalAmount)}</dd></div></dl>{children}</aside>
}
