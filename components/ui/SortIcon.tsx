import React from "react";
import { ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { SortDirection } from "../../hooks/useSortedList";

interface SortIconProps {
  active: boolean;
  direction: SortDirection;
}

export const SortIcon: React.FC<SortIconProps> = ({ active, direction }) => {
  if (!active) return <ArrowUpDown className="w-3 h-3 text-slate-300" />;
  return direction === "asc" ? <ArrowUp className="w-3 h-3 text-blue-600" /> : <ArrowDown className="w-3 h-3 text-blue-600" />;
};
