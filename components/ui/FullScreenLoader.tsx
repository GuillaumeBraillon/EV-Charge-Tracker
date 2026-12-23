import React from "react";
import { Loader2 } from "lucide-react";

interface FullScreenLoaderProps {
  message: string;
}

/** Chargement plein écran (identité, autorisations, données). */
export const FullScreenLoader: React.FC<FullScreenLoaderProps> = ({ message }) => (
  <div role="status" className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-50">
    <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
    <p className="text-slate-500 font-medium">{message}</p>
  </div>
);
