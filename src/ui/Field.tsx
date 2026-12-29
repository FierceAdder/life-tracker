import { useId, type ComponentProps } from 'react'

export function Field({ label, error, id, className = '', ...props }: ComponentProps<'input'> & { label: string; error?: string }) {
  const auto = useId()
  const inputId = id ?? auto
  const errorId = `${inputId}-error`
  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      <input
        {...props}
        id={inputId}
        className={`input ${className}`}
        aria-invalid={error ? true : props['aria-invalid']}
        aria-describedby={[props['aria-describedby'], error && errorId].filter(Boolean).join(' ') || undefined}
      />
      {error && <p className="field-error" id={errorId}>{error}</p>}
    </div>
  )
}
