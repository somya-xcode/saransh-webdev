import { api } from './api.js'

let loadPromise
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve()
  if (!loadPromise) {
    loadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://checkout.razorpay.com/v1/checkout.js'
      script.onload = resolve
      script.onerror = () => { script.remove(); loadPromise = null; reject(new Error('Razorpay could not load. You can try again or choose Cash on Delivery.')) }
      document.head.appendChild(script)
    })
  }
  return loadPromise
}

export async function payWithRazorpay(getSession) {
  await loadCheckout()
  const { data: session } = await getSession()
  try {
    const proof = await new Promise((resolve, reject) => {
      let failure
      const checkout = new window.Razorpay({
        key: session.keyId, order_id: session.gatewayOrderId, amount: session.amount, currency: session.currency,
        name: 'ShopZen', description: 'ShopZen online order', theme: { color: '#243d31' },
        prefill: { name: session.shippingAddress.name, email: session.shippingAddress.email, contact: session.shippingAddress.phone },
        modal: { ondismiss: () => reject(new Error(failure || 'Payment window closed. You can resume from My orders.')) },
        handler: resolve,
      })
      checkout.on('payment.failed', (result) => { failure = result.error?.description || 'Payment did not go through. You can try again.' })
      checkout.open()
    })
    const { data } = await api.post('/orders/razorpay/verify', { ...proof, id: session.id })
    return { order: data }
  } catch (error) {
    return { orderId: session.id, error }
  }
}
