'use client';

import React, { useId } from 'react';

export const COMMON_CARGO_TYPES = [
  'HSD (High-Speed Diesel)',
  'MGO (Marine Gas Oil)',
  'MFO (Marine Fuel Oil)',
  'MDO (Marine Diesel Oil)',
  'Biodiesel',
];

interface CargoTypeInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  required?: boolean;
}

export function CargoTypeInput({
  value,
  onChange,
  placeholder = 'e.g. HSD, MGO, or enter custom cargo grade...',
  className = 'w-full px-3 py-2 text-xs rounded-xl border border-slate-300 text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500 bg-white',
  required = false,
}: CargoTypeInputProps) {
  const listId = useId();

  return (
    <>
      <input
        type="text"
        list={listId}
        value={value}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={className}
      />
      <datalist id={listId}>
        {COMMON_CARGO_TYPES.map((opt) => (
          <option key={opt} value={opt} />
        ))}
      </datalist>
    </>
  );
}
