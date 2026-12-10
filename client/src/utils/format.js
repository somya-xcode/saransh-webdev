const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 })

export const money = (paise) => currency.format(paise / 100)
export const dateLabel = (value) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(value))
export const statusLabel = (status) => status[0].toUpperCase() + status.slice(1)
