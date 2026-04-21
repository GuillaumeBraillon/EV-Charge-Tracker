import { Loader2, Slash, Workflow } from "lucide-react";

interface N8nBadgeProps {
  status: "loading" | "success" | "missing";
}

export const N8nBadge: React.FC<N8nBadgeProps> = ({ status }) => {
  if (status === "loading") {
    return (
      <span className="flex items-center gap-1 rounded-full bg-blue-50 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-600">
        <Loader2 className="w-3 h-3 animate-spin" />
        N8N
      </span>
    );
  }

  if (status === "missing") {
    return (
      <span className="flex items-center gap-1 rounded-full bg-rose-50 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-rose-600">
        <span className="relative flex h-3.5 w-3.5 items-center justify-center">
          <Workflow className="h-3 w-3" />
          <Slash className="absolute h-4 w-4 text-rose-500" />
        </span>
        N8N
      </span>
    );
  }

  return (
    <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-600">
      <Workflow className="w-3 h-3" />
      N8N
    </span>
  );
};
