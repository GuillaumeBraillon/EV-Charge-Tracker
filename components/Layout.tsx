import React, { useState } from "react";
import { Zap, LayoutDashboard, LogOut, PlusCircle, List, User, Settings, Calculator, Sliders, Download, Share, PlusSquare } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";
import { ConfirmModal } from "./ConfirmModal";

interface LayoutProps {
  children: React.ReactNode;
  currentView: "dashboard" | "list" | "networks" | "estimation" | "settings";
  onNavigate: (view: "dashboard" | "list" | "networks" | "estimation" | "settings") => void;
  onAddSession: () => void;
  userEmail?: string;
  onSignOut: () => void;
}

export const Layout: React.FC<LayoutProps> = ({ children, currentView, onNavigate, onAddSession, userEmail, onSignOut }) => {
  const { isInstallable, isIOS, isStandalone, promptInstall } = usePWAInstall();
  const [showIOSInstructions, setShowIOSInstructions] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const appVersion = `v${__APP_VERSION__}`;

  // Determine if we should show ANY install button
  // Show if: (Browser says installable OR is iOS) AND (Not already installed)
  const showInstallButton = (isInstallable || isIOS) && !isStandalone;

  const handleInstallClick = () => {
    if (isIOS) {
      setShowIOSInstructions(true);
    } else {
      promptInstall();
    }
  };

  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "list", label: "Historique", icon: List },
    { id: "estimation", label: "Estimation", icon: Calculator },
    { id: "networks", label: "Réseaux", icon: Settings },
    { id: "settings", label: "Paramètres", icon: Sliders },
  ] as const;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 bg-slate-900 text-white fixed h-full z-10">
        <div className="p-6 flex items-center gap-3 border-b border-slate-700">
          <div className="bg-blue-600 p-2 rounded-lg">
            <Zap className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">EV Tracker</h1>
            <p className="text-xs text-slate-400 mt-1">{appVersion}</p>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
                currentView === item.id ? "bg-blue-600 text-white shadow-lg shadow-blue-900/20" : "text-slate-400 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <item.icon className="w-5 h-5" />
              <span className="font-medium">{item.label}</span>
            </button>
          ))}

          {/* Add Button in Sidebar */}
          <button
            onClick={onAddSession}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all text-emerald-400 hover:bg-slate-800 hover:text-emerald-300 font-bold mt-4 border border-slate-700"
          >
            <PlusCircle className="w-5 h-5" />
            <span>Ajouter</span>
          </button>

          {/* Install PWA Button (Desktop Sidebar) */}
          {showInstallButton && (
            <button
              onClick={handleInstallClick}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all text-indigo-300 hover:bg-slate-800 hover:text-indigo-200 mt-2 border border-dashed border-slate-700"
            >
              <Download className="w-5 h-5" />
              <span>Installer l'app</span>
            </button>
          )}
        </nav>

        <div className="p-4 border-t border-slate-700 mt-auto">
          <div className="flex items-center gap-3 px-4 py-2 text-slate-400">
            <User className="w-5 h-5 shrink-0" />
            <span className="text-sm truncate" title={userEmail}>
              {userEmail ?? "Utilisateur"}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowSignOutConfirm(true)}
            className="w-full flex items-center gap-3 px-4 py-2 rounded-xl text-sm text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <LogOut className="w-5 h-5" />
            Se déconnecter
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="md:hidden bg-slate-900 text-white p-4 flex items-center justify-between sticky top-0 z-20 shadow-md">
        <div className="flex items-center gap-2">
          <div className="bg-blue-600 p-1.5 rounded-lg">
            <Zap className="w-5 h-5 text-white" />
          </div>
          <div className="leading-tight">
            <h1 className="text-lg font-bold">EV Tracker</h1>
            <p className="text-[10px] text-slate-400">{appVersion}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Install PWA Button (Mobile Header) */}
          {showInstallButton && (
            <button
              onClick={handleInstallClick}
              className="p-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow-sm animate-in fade-in"
              title="Installer l'application"
            >
              <Download className="w-5 h-5" />
            </button>
          )}

          {/* Mobile Settings Button */}
          <button
            onClick={() => onNavigate("settings")}
            aria-label="Paramètres"
            className={`p-2 rounded-lg transition-colors ${currentView === "settings" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white hover:bg-slate-800"}`}
          >
            <Sliders className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setShowSignOutConfirm(true)}
            aria-label="Se déconnecter"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 md:ml-64 pb-20 md:pb-6 p-4 md:p-8 max-w-7xl mx-auto w-full">{children}</main>

      {/* Mobile Bottom Navigation */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 px-4 py-2 flex justify-between items-center z-20 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
        {navItems.slice(0, 2).map((item) => (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            className={`flex flex-col items-center gap-1 p-2 min-w-[60px] ${currentView === item.id ? "text-blue-600" : "text-slate-400"}`}
          >
            <item.icon className={`w-6 h-6 ${currentView === item.id ? "fill-current opacity-20" : ""}`} strokeWidth={currentView === item.id ? 2.5 : 2} />
            <span className="text-xs font-medium">{item.label}</span>
          </button>
        ))}

        {/* Center Add Button */}
        <button onClick={onAddSession} className="flex flex-col items-center justify-center -mt-8">
          <div className="w-14 h-14 bg-blue-600 rounded-full flex items-center justify-center shadow-lg shadow-blue-600/30 text-white">
            <PlusCircle className="w-8 h-8" />
          </div>
          <span className="text-xs font-bold text-blue-600 mt-1">Ajouter</span>
        </button>

        {navItems.slice(2, 4).map((item) => (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            className={`flex flex-col items-center gap-1 p-2 min-w-[60px] ${currentView === item.id ? "text-blue-600" : "text-slate-400"}`}
          >
            <item.icon className={`w-6 h-6 ${currentView === item.id ? "fill-current opacity-20" : ""}`} strokeWidth={currentView === item.id ? 2.5 : 2} />
            <span className="text-xs font-medium">{item.label}</span>
          </button>
        ))}
      </div>

      <ConfirmModal
        isOpen={showSignOutConfirm}
        onClose={() => setShowSignOutConfirm(false)}
        onConfirm={() => {
          setShowSignOutConfirm(false);
          onSignOut();
        }}
        title="Se déconnecter ?"
        message={userEmail ? `Vous êtes connecté avec ${userEmail}.` : "Vous devrez vous reconnecter avec Google."}
        confirmLabel="Se déconnecter"
        variant="info"
      />

      {/* Modal Instructions iOS */}
      <ConfirmModal
        isOpen={showIOSInstructions}
        onClose={() => setShowIOSInstructions(false)}
        onConfirm={() => setShowIOSInstructions(false)}
        title="Installation sur iOS"
        message={
          <div className="space-y-4">
            <p>Pour installer cette application sur votre iPhone/iPad :</p>
            <ol className="list-decimal pl-5 space-y-2 text-slate-700">
              <li>
                Appuyez sur le bouton <strong>Partager</strong> <Share className="w-4 h-4 inline mx-1" /> dans la barre de navigation Safari.
              </li>
              <li>
                Faites défiler vers le bas et appuyez sur <strong>Sur l'écran d'accueil</strong> <PlusSquare className="w-4 h-4 inline mx-1" />.
              </li>
              <li>
                Appuyez sur <strong>Ajouter</strong> en haut à droite.
              </li>
            </ol>
          </div>
        }
        confirmLabel="Compris"
        cancelLabel="Fermer"
        variant="info"
      />
    </div>
  );
};
