import { AlertCircle, Inbox, LoaderCircle } from 'lucide-react';
import type { ManifestStatus } from '@wtp/shared-types';

const statusStyles: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-700',
  SUBMITTED: 'bg-blue-50 text-blue-700',
  PRODUCER_CONFIRMED: 'bg-blue-50 text-blue-700',
  TRANSPORTER_ASSIGNED: 'bg-blue-50 text-blue-700',
  COLLECTED: 'bg-amber-50 text-amber-700',
  IN_TRANSIT: 'bg-amber-50 text-amber-700',
  RECEIVED: 'bg-amber-50 text-amber-700',
  PARTIALLY_RECEIVED: 'bg-amber-50 text-amber-700',
  TREATMENT_IN_PROGRESS: 'bg-amber-50 text-amber-700',
  TREATMENT_COMPLETED: 'bg-green-50 text-green-700',
  CLOSED: 'bg-green-50 text-green-700',
  REJECTED: 'bg-red-50 text-red-700',
  CANCELLED: 'bg-red-50 text-red-700',
  INCIDENT_REPORTED: 'bg-red-50 text-red-700',
  RETURNED: 'bg-red-50 text-red-700',
  SCHEDULED: 'bg-blue-50 text-blue-700',
  IN_PROGRESS: 'bg-amber-50 text-amber-700',
  COMPLETED: 'bg-green-50 text-green-700',
  REQUESTED: 'bg-blue-50 text-blue-700',
  OVERDUE: 'bg-red-50 text-red-700',
  VERIFIED: 'bg-green-50 text-green-700',
  ACKNOWLEDGED: 'bg-blue-50 text-blue-700',
  RESOLVED: 'bg-green-50 text-green-700',
};

export function StatusBadge({ status }: { status: ManifestStatus | string }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[status] ?? 'bg-slate-100 text-slate-700'}`}>
      {status}
    </span>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-12 text-center text-slate-500">
      <Inbox aria-hidden="true" className="h-8 w-8" />
      <p className="text-sm">{message}</p>
    </div>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500" role="status">
      <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
      {label}
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
      <AlertCircle aria-hidden="true" className="h-5 w-5 shrink-0" />
      {message}
    </div>
  );
}

export interface TimelineItem {
  id: string;
  title: string;
  description?: string;
  timestamp: string;
}

export function Timeline({ items }: { items: TimelineItem[] }) {
  if (items.length === 0) return <EmptyState message="No events recorded" />;
  return (
    <ol className="relative border-s border-slate-200 ps-5">
      {items.map((item) => (
        <li key={item.id} className="mb-5 ms-1">
          <span className="absolute -start-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-white bg-blue-700" />
          <div className="text-sm font-medium text-slate-800">{item.title}</div>
          {item.description ? <div className="text-sm text-slate-500">{item.description}</div> : null}
          <time className="text-xs text-slate-400">{new Date(item.timestamp).toLocaleString()}</time>
        </li>
      ))}
    </ol>
  );
}
