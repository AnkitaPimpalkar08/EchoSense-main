import React from 'react';

// New, theme-aware color definitions
const gradients = {
  light: {
    featureMap: "linear-gradient(to right, #4b0082, #f9f871)",
    spectrogram: "linear-gradient(to right, #0d0887, #6a00a8, #b12a90, #e16462, #fca636, #f0f921)",
  },
  dark: {
    featureMap: "linear-gradient(to right, #00f, #ff0)",
    spectrogram: "linear-gradient(to right, #0d0887, #6a00a8, #b12a90, #e16462, #fca636, #f0f921)",
  }
};

interface ColourScaleProps {
  width?: number;
  height?: number;
  min?: number;
  max?: number;
  type?: 'featureMap' | 'spectrogram';
}

const ColourScale: React.FC<ColourScaleProps> = ({
  width = 200,
  height = 10,
  min = -1,
  max = 1,
  type = 'featureMap'
}) => {
  return (
    <div className="flex flex-col items-end space-y-1">
      <div
        className="rounded-md"
        style={{
          width: `${width}px`,
          height: `${height}px`,
          // The CSS variables will be defined in the global CSS based on the theme
          background: `var(--color-gradient-${type})`,
        }}
      />
      <div className="flex w-full justify-between">
        <span className="text-xs text-neutral-500 dark:text-neutral-400">{type === 'spectrogram' ? 'Low' : min}</span>
        <span className="text-xs text-neutral-500 dark:text-neutral-400">{type === 'spectrogram' ? 'High' : max}</span>
      </div>
       {/* Injecting styles directly for standalone component demonstration */}
      <style jsx global>{`
        :root {
          --color-gradient-featureMap: ${gradients.light.featureMap};
          --color-gradient-spectrogram: ${gradients.light.spectrogram};
        }
        .dark {
          --color-gradient-featureMap: ${gradients.dark.featureMap};
          --color-gradient-spectrogram: ${gradients.dark.spectrogram};
        }
      `}</style>
    </div>
  );
};

export default ColourScale;
