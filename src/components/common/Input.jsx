import { forwardRef } from 'react';

export const Input = forwardRef(function Input(
  { label, error, hint, id, className = '', ...props },
  ref
) {
  const inputId = id || props.name;
  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="mb-1.5 block text-sm font-medium text-slate-700"
        >
          {label}
          {props.required && <span className="ml-1 text-danger">*</span>}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        className={`w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-ring ${
          error
            ? 'border-danger focus-visible:ring-danger'
            : 'border-slate-300'
        } ${className}`}
        {...props}
      />
      {hint && !error && (
        <p className="mt-1 text-xs text-slate-500">{hint}</p>
      )}
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
});
