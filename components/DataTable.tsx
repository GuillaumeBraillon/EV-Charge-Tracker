import React, { useState, ReactNode } from "react";
import { ArrowUpDown, ChevronUp, ChevronDown } from "lucide-react";

export interface ColumnDef<T> {
  header: string | ReactNode;
  accessorKey?: keyof T;
  accessorFn?: (row: T) => string | number | boolean | null | undefined;
  cell?: (info: { row: T; value: unknown }) => ReactNode;
  className?: string;
  sortable?: boolean;
}

interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
  keyField?: keyof T; // Unique ID field name (default: 'id')
}

const getSortValue = <T,>(row: T, col: ColumnDef<T>) => {
  if (col.accessorFn) return col.accessorFn(row);
  if (col.accessorKey) return row[col.accessorKey];
  return "";
};

export function DataTable<T extends Record<string, unknown>>({
  data,
  columns,
  onRowClick,
  emptyMessage = "Aucune donnée disponible",
  // keyField needs to be cast as it's used for indexing but T keys are unknown
  keyField = "id" as keyof T,
}: DataTableProps<T>) {
  const [sortConfig, setSortConfig] = useState<{ key: number; direction: "asc" | "desc" } | null>(null);

  const handleSort = (colIndex: number) => {
    if (!columns[colIndex].sortable) return;

    setSortConfig((current) => {
      if (current?.key === colIndex) {
        return { key: colIndex, direction: current.direction === "asc" ? "desc" : "asc" };
      }
      return { key: colIndex, direction: "asc" };
    });
  };

  // getSortValue removed from here as it is now defined outside

  const sortedData = React.useMemo(() => {
    if (!sortConfig) return data;

    const col = columns[sortConfig.key];

    return [...data].sort((a, b) => {
      const aValue = getSortValue(a, col);
      const bValue = getSortValue(b, col);

      if (aValue === bValue) return 0;

      // Handle nulls/undefined
      if (aValue === null || aValue === undefined) return 1;
      if (bValue === null || bValue === undefined) return -1;

      // String comparison
      if (typeof aValue === "string" && typeof bValue === "string") {
        return sortConfig.direction === "asc" ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
      }

      // Number comparison
      return sortConfig.direction === "asc" ? (aValue > bValue ? 1 : -1) : aValue < bValue ? 1 : -1;
    });
  }, [data, sortConfig, columns]);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 text-slate-500 font-medium">
            <tr>
              {columns.map((col, idx) => (
                <th
                  key={idx}
                  className={`px-6 py-4 ${col.sortable ? "cursor-pointer hover:bg-slate-100 select-none" : ""} ${col.className || ""}`}
                  onClick={() => handleSort(idx)}
                >
                  <div className={`flex items-center gap-1 ${col.className?.includes("text-right") ? "justify-end" : ""}`}>
                    {col.header}
                    {col.sortable && (
                      <span className="text-slate-400">
                        {sortConfig?.key === idx ? (
                          sortConfig.direction === "asc" ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-50" />
                        )}
                      </span>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sortedData.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-6 py-10 text-center text-slate-400 italic">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              sortedData.map((row, rowIdx) => (
                <tr
                  key={String(row[keyField] || rowIdx)}
                  onClick={() => onRowClick && onRowClick(row)}
                  className={`transition-colors group ${onRowClick ? "hover:bg-slate-50/80 cursor-pointer" : ""}`}
                >
                  {columns.map((col, colIdx) => (
                    <td key={colIdx} className={`px-6 py-4 ${col.className || ""}`}>
                      {col.cell
                        ? col.cell({ row, value: col.accessorKey ? row[col.accessorKey] : undefined })
                        : col.accessorKey
                          ? String(row[col.accessorKey] ?? "")
                          : null}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
