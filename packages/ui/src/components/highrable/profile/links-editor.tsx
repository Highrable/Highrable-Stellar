"use client";

/**
 * LinksEditor: where the owner adds, edits, reorders and removes their
 * links, inside an "Edit Links" Modal (the parent supplies Cancel and "Save
 * Links"). One row per link: a move handle, a site select, the URL field and
 * a remove button. Rows reorder by dragging the handle, or with the Up and
 * Down arrow keys on it. "Add Link" adds an empty row, up to 8. URL errors
 * show after leaving the field: "Enter a full link that starts with
 * https://". Use `linksAreValid` before saving.
 */

import { GripVertical, Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";

import type { IProfileLink, TLinkSite } from "./link-list";
import type { KeyboardEvent } from "react";

import { Button } from "../../ui/button";
import { LINK_SITES } from "./link-list";

const MAX_LINKS = 8;

const isHttps = (value: string) => {
  try {
    return new URL(value.trim()).protocol === "https:";
  } catch {
    return false;
  }
};

export const linksAreValid = (links: readonly IProfileLink[]) =>
  links.every((link) => isHttps(link.url));

interface ILinksEditorProps {
  readonly value: readonly IProfileLink[];
  readonly onChange: (links: IProfileLink[]) => void;
  /** Makes ids for new rows. */
  readonly createId?: () => string;
}

const CONTROL =
  "h-10 w-full rounded-hr-md border border-line-strong bg-surface px-3 text-body text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus aria-invalid:border-danger-text max-sm:text-base";

export function LinksEditor({
  value,
  onChange,
  createId = () => Math.random().toString(36).slice(2),
}: ILinksEditorProps) {
  const baseId = useId();
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [dragId, setDragId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const update = (id: string, patch: Partial<IProfileLink>) =>
    onChange(value.map((link) => (link.id === id ? { ...link, ...patch } : link)));

  const move = (from: number, to: number) => {
    if (to < 0 || to >= value.length || from === to) return;
    const next = [...value];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved!);
    onChange(next);
    setAnnouncement(`Moved to position ${to + 1} of ${value.length}.`);
  };

  const onHandleKey = (event: KeyboardEvent, index: number) => {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      move(index, index - 1);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      move(index, index + 1);
    }
  };

  return (
    <div className="grid gap-3">
      <ol className="m-0 grid list-none gap-3 p-0">
        {value.map((link, index) => {
          const urlId = `${baseId}-${link.id}-url`;
          const error = touched[link.id] && !isHttps(link.url);
          return (
            <li
              key={link.id}
              onDragOver={(event) => {
                if (dragId) event.preventDefault();
              }}
              onDrop={() => {
                if (!dragId) return;
                move(
                  value.findIndex((item) => item.id === dragId),
                  index,
                );
                setDragId(null);
              }}
              className="grid grid-cols-[28px_1fr_36px] items-start gap-2 sm:grid-cols-[28px_150px_1fr_36px]"
            >
              <button
                type="button"
                draggable
                onDragStart={() => setDragId(link.id)}
                onDragEnd={() => setDragId(null)}
                onKeyDown={(event) => onHandleKey(event, index)}
                aria-label={`Move link ${index + 1}. Use the up and down arrow keys.`}
                className="mt-1.5 grid h-7 cursor-grab place-items-center rounded-hr-sm text-ink-3 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
              >
                <GripVertical className="size-4" aria-hidden="true" />
              </button>
              <select
                aria-label={`Site for link ${index + 1}`}
                value={link.site}
                onChange={(event) => update(link.id, { site: event.target.value as TLinkSite })}
                className={CONTROL}
              >
                {LINK_SITES.map((site) => (
                  <option key={site.value} value={site.value}>
                    {site.label}
                  </option>
                ))}
              </select>
              <div className="col-start-2 row-start-2 grid gap-1 sm:col-start-auto sm:row-start-auto">
                <input
                  id={urlId}
                  type="url"
                  inputMode="url"
                  placeholder="https://"
                  aria-label={`Link ${index + 1} address`}
                  aria-invalid={error || undefined}
                  aria-describedby={error ? `${urlId}-error` : undefined}
                  value={link.url}
                  onChange={(event) => update(link.id, { url: event.target.value })}
                  onBlur={() => setTouched((current) => ({ ...current, [link.id]: true }))}
                  className={CONTROL}
                />
                {error ? (
                  <p id={`${urlId}-error`} className="m-0 text-caption text-danger-text">
                    Enter a full link that starts with https://
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => onChange(value.filter((item) => item.id !== link.id))}
                aria-label={`Remove link ${index + 1}`}
                className="col-start-3 row-start-1 grid size-9 place-items-center rounded-hr-md text-ink-2 hover:bg-surface-sunken hover:text-danger-text focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus sm:col-start-auto"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ol>
      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
      {value.length < MAX_LINKS ? (
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => onChange([...value, { id: createId(), site: "website", url: "" }])}
        >
          <Plus aria-hidden="true" />
          Add Link
        </Button>
      ) : (
        <p className="m-0 text-caption text-ink-3">You can add up to {MAX_LINKS} links.</p>
      )}
    </div>
  );
}
