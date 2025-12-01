import React, { useMemo } from 'react';


const lerp = (a: number, b: number, amount: number) => a + amount * (b - a);
// Function to interpolate between two RGB colors
const lerpColor = (colorA: number[], colorB: number[], amount: number): string => {
  const r = Math.round(lerp(colorA[0], colorB[0], amount));
  const g = Math.round(lerp(colorA[1], colorB[1], amount));
  const b = Math.round(lerp(colorA[2], colorB[2], amount));
  return `rgb(${r},${g},${b})`;
};


const plasmaColors: number[][] = [[13, 8, 135], [84, 2, 163], [148, 29, 138], [204, 71, 98], [248, 129, 57], [240, 249, 33]];


const viridisColors: number[][] = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]]; // Dark theme
const infernoColors: number[][] = [[0, 0, 4], [52, 13, 93], [126, 22, 102], [195, 59, 61], [252, 144, 9], [240, 249, 33]];   

const getColorFromMap = (value: number, colorMap: number[][]): string => {
  const scaledValue = value * (colorMap.length - 1);
  const lowerIndex = Math.floor(scaledValue);
  const upperIndex = Math.ceil(scaledValue);
  const amount = scaledValue - lowerIndex;
  
  const lowerColor = colorMap[lowerIndex];
  const upperColor = colorMap[upperIndex];
  
  if (!lowerColor || !upperColor) return 'rgb(128,128,128)';

  return lerpColor(lowerColor, upperColor, amount);
};


interface FeatureMapProps {
  data: number[][];
  title: string;
  internal?: boolean;
  spectogram?: boolean;
}

const FeatureMap: React.FC<FeatureMapProps> = ({ data, title, internal = false, spectogram = false }) => {
  const renderedMap = useMemo(() => {
    if (!data || data.length === 0 || !data[0] || data[0].length === 0) return null;

    const flatData = data.flat();
    const min = Math.min(...flatData);
    const max = Math.max(...flatData);
    const range = max - min;
    
    const isDark = typeof window !== 'undefined' && document.documentElement.classList.contains('dark');
    const colorMap = spectogram ? plasmaColors : (isDark ? viridisColors : infernoColors);

    return (
      <div
        className="grid gap-px"
        style={{ gridTemplateColumns: `repeat(${data[0].length}, minmax(0, 1fr))` }}
      >
        {data.map((row, i) =>
          row.map((value, j) => {
            const normalized = range > 0 ? (value - min) / range : 0;
            const color = getColorFromMap(normalized, colorMap);
            return (
              <div
                key={`${i}-${j}`}
                className="aspect-square"
                style={{ backgroundColor: color }}
              />
            );
          })
        )}
      </div>
    );
  }, [data, spectogram]);

  if (!data || data.length === 0) return null;

  return (
    <div className="w-full space-y-1.5">
       <div className={`overflow-hidden rounded-md border border-neutral-200 dark:border-neutral-800`}>
         {renderedMap}
      </div>
      <p className={`text-center text-xs ${internal ? 'text-neutral-500 dark:text-neutral-400' : 'text-neutral-600 dark:text-neutral-300'}`}>
        {title}
      </p>
    </div>
  );
};

export default FeatureMap;
