/**
 * EvidenceList: files and links each side gave as evidence, plus files from
 * the original work submission. Each row: type icon, name, who added it and
 * when, size, a "Protected" badge when downloads are locked, and "View"
 * (opens the MediaViewer through `onView`). With `logsProtectedViews` the
 * row says admin views are logged. Pass `groups` to split by party when
 * there are more than five files. Empty state explains how to add evidence.
 */

import { FileImage, FileText, FileVideo, Link2, File } from "lucide-react";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { Button } from "../../ui/button";
import { StatusBadge } from "../core/status-badge";

export interface IEvidenceFile {
  readonly id: string;
  readonly name: string;
  readonly kind: "image" | "video" | "document" | "link" | "other";
  /** "Maya Reyes, Jan 12" or "From the job, Jan 2" */
  readonly meta: ReactNode;
  readonly size?: string;
  readonly protected?: boolean;
}

const KIND_ICON: Record<IEvidenceFile["kind"], LucideIcon> = {
  image: FileImage,
  video: FileVideo,
  document: FileText,
  link: Link2,
  other: File,
};

function Rows({
  files,
  onView,
  logsProtectedViews,
}: {
  readonly files: readonly IEvidenceFile[];
  readonly onView: (file: IEvidenceFile) => void;
  readonly logsProtectedViews: boolean;
}) {
  return (
    <ul className="m-0 list-none rounded-hr-lg border border-line bg-surface p-0">
      {files.map((file) => {
        const Icon = KIND_ICON[file.kind];
        return (
          <li
            key={file.id}
            className="grid grid-cols-[36px_1fr_auto] items-center gap-3 border-t border-line px-4 py-3 first:border-t-0"
          >
            <span
              aria-hidden="true"
              className="grid size-9 place-items-center rounded-hr-md bg-surface-sunken text-ink-2"
            >
              <Icon className="size-[18px]" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-body-sm font-semibold text-ink">{file.name}</div>
              <div className="text-caption text-ink-3">
                {file.meta}
                {file.size ? `, ${file.size}` : null}
                {file.protected && logsProtectedViews ? ". Your view is logged." : null}
              </div>
            </div>
            <span className="flex items-center gap-2">
              {file.protected ? <StatusBadge>Protected</StatusBadge> : null}
              <Button
                variant="outline"
                size="sm"
                onClick={() => onView(file)}
                aria-label={`View ${file.name}`}
              >
                View
              </Button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

interface IEvidenceListProps {
  readonly files?: readonly IEvidenceFile[];
  /** Grouped by party; each group gets a small heading. */
  readonly groups?: readonly {
    readonly label: ReactNode;
    readonly files: readonly IEvidenceFile[];
  }[];
  readonly onView: (file: IEvidenceFile) => void;
  readonly logsProtectedViews?: boolean;
  readonly emptyText?: ReactNode;
  readonly className?: string;
}

export function EvidenceList({
  files = [],
  groups,
  onView,
  logsProtectedViews = false,
  emptyText = "No evidence yet. Each side can add files from their dispute page.",
  className,
}: IEvidenceListProps) {
  const total = groups ? groups.reduce((sum, group) => sum + group.files.length, 0) : files.length;
  if (total === 0) {
    return (
      <p
        className={cn(
          "m-0 rounded-hr-lg border border-dashed border-line-strong px-4 py-6 text-center text-body-sm text-ink-2",
          className,
        )}
      >
        {emptyText}
      </p>
    );
  }
  if (groups) {
    return (
      <div className={cn("grid gap-4", className)}>
        {groups
          .filter((group) => group.files.length > 0)
          .map((group, index) => (
            <section key={index} className="grid gap-2">
              <h4 className="m-0 text-label text-ink">{group.label}</h4>
              <Rows files={group.files} onView={onView} logsProtectedViews={logsProtectedViews} />
            </section>
          ))}
      </div>
    );
  }
  return (
    <div className={className}>
      <Rows files={files} onView={onView} logsProtectedViews={logsProtectedViews} />
    </div>
  );
}
