"use client";
import { useRef } from "react";

/** Text that can be edited in place. Enter or leaving the field saves, Escape cancels. */
export function EditableText({ value, label, onSave }: { value: string; label: string; onSave: (text: string) => void }) {
  const cancelled = useRef(false);
  return (
    <textarea
      key={value}
      className="editable"
      aria-label={label}
      rows={1}
      defaultValue={value}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === "Escape") {
          cancelled.current = true;
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => {
        const text = e.currentTarget.value.replace(/\s+/g, " ").trim();
        if (cancelled.current || !text) e.currentTarget.value = value;
        else if (text !== value) onSave(text);
        cancelled.current = false;
      }}
    />
  );
}
