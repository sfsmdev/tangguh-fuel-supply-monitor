'use client';

import React, { useId } from 'react';

export const COMMON_CARGO_TYPES = [
  'HSD / Solar',
  'MGO',
  'MFO',
  'Biosolar',
  'Marine Diesel Oil',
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
  placeholder = 'Contoh: HSD / Solar, MGO, atau ketik kustom...',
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
