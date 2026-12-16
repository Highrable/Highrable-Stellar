"use client";

/**
 * SkillsInput: type a skill, press Enter or comma, and it becomes a chip.
 * For freelancer skills and job requirements. Chips sit inside the field
 * with a remove button each; Backspace on an empty field removes the last
 * chip. Suggestions show below as TagChips to tap. Up to 15 skills; put it
 * in a Field with `hint={`${value.length} of 15`}`. Skills keep the casing
 * the person typed; duplicates (ignoring case) are skipped.
 */

import { useState } from "react";

import type { KeyboardEvent } from "react";

import { cn } from "../../../lib/utils";
import { TagChip } from "../social/tag-chip";

interface ISkillsInputProps {
  readonly value: readonly string[];
  readonly onChange: (skills: string[]) => void;
  readonly suggestions?: readonly string[];
  readonly max?: number;
  readonly placeholder?: string;
  /** Wired by Field. */
  readonly id?: string;
  readonly "aria-describedby"?: string;
  readonly "aria-invalid"?: boolean;
  readonly className?: string;
}

export function SkillsInput({
  value,
  onChange,
  suggestions = [],
  max = 15,
  placeholder = "Add a skill",
  id,
  className,
  ...aria
}: ISkillsInputProps) {
  const [draft, setDraft] = useState("");
  const full = value.length >= max;
  const has = (skill: string) => value.some((item) => item.toLowerCase() === skill.toLowerCase());

  const add = (raw: string) => {
    const skill = raw.trim().replace(/,+$/, "").trim();
    if (!skill || full || has(skill)) return;
    onChange([...value, skill]);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      add(draft);
      setDraft("");
    } else if (event.key === "Backspace" && draft === "" && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  const open = suggestions.filter((skill) => !has(skill));

  return (
    <div className={cn("grid gap-2.5", className)}>
      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-hr-md border border-line-strong bg-surface px-2 py-1.5 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-1 has-[input:focus-visible]:outline-focus has-[input[aria-invalid=true]]:border-danger-text">
        {value.map((skill, index) => (
          <TagChip
            key={`${skill}-${index}`}
            onRemove={() => onChange(value.filter((_, i) => i !== index))}
            removeLabel={`Remove ${skill}`}
          >
            {skill}
          </TagChip>
        ))}
        <input
          id={id}
          {...aria}
          value={draft}
          disabled={full}
          placeholder={full ? `${max} skills added` : placeholder}
          onChange={(event) => {
            const next = event.target.value;
            if (next.includes(",")) {
              next.split(",").slice(0, -1).forEach(add);
              setDraft(next.split(",").pop() ?? "");
            } else {
              setDraft(next);
            }
          }}
          onKeyDown={onKeyDown}
          onBlur={() => {
            add(draft);
            setDraft("");
          }}
          className="h-7 min-w-[120px] flex-1 border-0 bg-transparent px-1 text-body text-ink outline-none placeholder:text-ink-3 max-sm:text-base"
        />
      </div>
      {open.length > 0 && !full ? (
        <div className="flex flex-wrap gap-1.5" aria-label="Suggested skills" role="group">
          {open.map((skill) => (
            <TagChip key={skill} pressed={false} onClick={() => add(skill)}>
              {skill}
            </TagChip>
          ))}
        </div>
      ) : null}
    </div>
  );
}
