export function totalsFor(items) {
  const subtotal = items.reduce((total, { product, quantity }) => total + product.price * quantity, 0)
  const deliveryFee = subtotal > 0 && subtotal < 199900 ? 7900 : 0
  return { subtotal, deliveryFee, totalAmount: subtotal + deliveryFee }
}
