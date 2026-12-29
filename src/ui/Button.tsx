import type { ComponentProps } from 'react'

export function Button({ variant = 'quiet', className = '', ...props }: ComponentProps<'button'> & { variant?: 'solid' | 'quiet' | 'danger' }) {
  return <button {...props} className={`btn btn-${variant} ${className}`} />
}
