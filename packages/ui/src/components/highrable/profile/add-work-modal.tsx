"use client";

/**
 * AddWorkModal: add or edit one portfolio item. A SegmentedControl at the
 * top picks "Upload Files" or "Add a Link"; only the matching fields show.
 * Upload: the parent's FileUploadZone (`uploadZone`, with its own limits and
 * upload logic), then title and optional description. Link: URL (must start
 * with https://), title, optional description. Footer: Cancel and "Save
 * Work" ("Save Changes" when editing). While uploads run, saving is disabled
 * and the footer note says why.
 */

import { Loader2 } from "lucide-react";
import { useState } from "react";

import type { ReactNode } from "react";

import { Button } from "../../ui/button";
import { Field } from "../core/field";
import { SegmentedControl } from "../forms/segmented-control";
import { TextArea, TextInput } from "../forms/text-input";
import { Modal } from "../modals/modal";

export type TWorkSource = "upload" | "link";

export interface IWorkDraft {
  readonly source: TWorkSource;
  readonly url?: string;
  readonly title: string;
  readonly description?: string;
}

interface IAddWorkModalProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /** The item being edited; omit to add new work. */
  readonly item?: IWorkDraft;
  readonly uploadZone?: ReactNode;
  /** Files are still uploading. */
  readonly uploading?: boolean;
  /** At least one file is uploaded and ready. */
  readonly hasFiles?: boolean;
  readonly onSave: (draft: IWorkDraft) => Promise<void> | void;
}

const isHttpsUrl = (value: string) => {
  try {
    return new URL(value.trim()).protocol === "https:";
  } catch {
    return false;
  }
};

export function AddWorkModal({
  open,
  onOpenChange,
  item,
  uploadZone,
  uploading = false,
  hasFiles = false,
  onSave,
}: IAddWorkModalProps) {
  const [source, setSource] = useState<TWorkSource>(item?.source ?? "upload");
  const [url, setUrl] = useState(item?.url ?? "");
  const [title, setTitle] = useState(item?.title ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [touched, setTouched] = useState({ url: false, title: false });
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  // Start fresh each time it opens (React's "adjust state when a prop changes").
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setSource(item?.source ?? "upload");
      setUrl(item?.url ?? "");
      setTitle(item?.title ?? "");
      setDescription(item?.description ?? "");
      setTouched({ url: false, title: false });
      setFailed(false);
    }
  }

  const urlError =
    source === "link" && touched.url && !isHttpsUrl(url)
      ? "Enter a full link that starts with https://"
      : undefined;
  const titleError = touched.title && !title.trim() ? "Give this work a title." : undefined;
  const ready =
    title.trim().length > 0 &&
    (source === "link" ? isHttpsUrl(url) : hasFiles || Boolean(item)) &&
    !uploading;

  const save = async () => {
    setTouched({ url: true, title: true });
    if (!ready) return;
    setSaving(true);
    setFailed(false);
    try {
      await onSave({
        source,
        url: source === "link" ? url.trim() : undefined,
        title: title.trim(),
        description: description.trim() || undefined,
      });
      onOpenChange(false);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={item ? "Edit Work" : "Add Work"}
      description="Show a project you're proud of."
      footerNote={
        uploading
          ? "Wait for the uploads to finish."
          : failed
            ? "It wasn't saved. Try again."
            : undefined
      }
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || uploading}>
            {saving ? (
              <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : null}
            {item ? "Save Changes" : "Save Work"}
          </Button>
        </>
      }
    >
      <SegmentedControl
        label="Type of work"
        options={[
          { value: "upload", label: "Upload Files" },
          { value: "link", label: "Add a Link" },
        ]}
        value={source}
        onChange={setSource}
        className="justify-self-start"
      />
      {source === "upload" ? (
        uploadZone
      ) : (
        <Field label="Link" error={urlError}>
          <TextInput
            type="url"
            inputMode="url"
            placeholder="https://"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            onBlur={() => setTouched((current) => ({ ...current, url: true }))}
          />
        </Field>
      )}
      <Field label="Title" error={titleError}>
        <TextInput
          value={title}
          maxLength={120}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={() => setTouched((current) => ({ ...current, title: true }))}
        />
      </Field>
      <Field label="Description" optional>
        <TextArea
          rows={3}
          placeholder="What you did and who it was for"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </Field>
    </Modal>
  );
}
