
import React from 'react';

interface RangeSliderProps {
    value: number;
    onChange: (val: number) => void;
    min?: number;
    max?: number;
    step?: number;
    label: string;
    colorClass?: string;
}

export const RangeSlider: React.FC<RangeSliderProps> = ({ 
    value, onChange, min = 0, max = 100, step = 1, label, colorClass = "bg-blue-600" 
}) => {
    const percentage = ((value - min) / (max - min)) * 100;
    
    // Helper to dismiss keyboard immediately when touching slider
    const dismissKeyboard = () => {
        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
    };

    return (
        <div 
            className="w-full select-none touch-none"
            onTouchStart={dismissKeyboard}
            onMouseDown={dismissKeyboard}
        >
            <div className="flex justify-between items-end mb-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wide">{label}</label>
                <span className={`text-xl font-bold ${colorClass.replace('bg-', 'text-')}`}>{value}%</span>
            </div>
            <div className="relative h-10 flex items-center">
                <input 
                    type="range" 
                    min={min} max={max} step={step}
                    value={value}
                    onChange={(e) => onChange(Number(e.target.value))}
                    className="absolute w-full h-full opacity-0 cursor-pointer z-20"
                />
                <div className="w-full h-4 bg-slate-100 rounded-full overflow-hidden relative z-10 border border-slate-200">
                    <div 
                        className={`h-full ${colorClass} transition-all duration-75 ease-out`} 
                        style={{ width: `${percentage}%` }}
                    />
                </div>
                <div 
                    className="absolute h-8 w-8 bg-white border-2 border-slate-200 rounded-full shadow-md z-10 pointer-events-none transition-all duration-75 ease-out flex items-center justify-center"
                    style={{ left: `calc(${percentage}% - 16px)` }}
                >
                    <div className={`w-2 h-2 rounded-full ${colorClass}`}></div>
                </div>
            </div>
        </div>
    );
};
